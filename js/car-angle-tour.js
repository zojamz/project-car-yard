(function (global) {
    'use strict';
    const angleLabels = ['hero_34','side_profile','rear_34','aerial_top','front_detail','wheel_brake','interior_pov','rear_cargo','powertrain_bay'];
    const zones = [
        { id:'brakes', label:'Brakes & rotors', x:31, y:66, keys:['brake','rotor','shoe','wheel cylinder'] },
        { id:'suspension', label:'Suspension / lift', x:47, y:72, keys:['shock','spring','suspension','lift'] },
        { id:'lighting', label:'Lighting', x:76, y:42, keys:['headlamp','headlight','lighting','led'] },
        { id:'wheels', label:'Wheels & tyres', x:70, y:68, keys:['wheel','tyre','tire','rim'] },
        { id:'powertrain', label:'Engine / EV system', x:56, y:45, keys:['engine','battery','injector','fuel','turbo','alternator','starter','inverter','motor','coolant'] },
        { id:'exterior', label:'Exterior / aero', x:83, y:62, keys:['exhaust','aero','bull bar','bull-bar','intake','skid','mud flap','winch'] },
        { id:'interior', label:'Interior / comfort', x:44, y:36, keys:['cabin','interior','infotainment','mat','radio','camera'] }
    ];
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[char]));

    function categoryFor(item) {
        const text = `${item.name || ''} ${item.category || ''}`.toLowerCase();
        return zones.find((zone) => zone.keys.some((key) => text.includes(key)))?.id || '';
    }

    function CarAngleTour(container, vehicle) {
        this.container = container;
        this.vehicle = vehicle;
        this.angle = 'hero_34';
        this.time = 'day';
        this.mode = 'angles';
        this.videoWantsPlay = !reduced;
        this.hotspots = true;
        this.activeZone = '';
        this.parts = global.NyumbaFitment?.matchSpareParts(vehicle) || [];
        this.additionals = global.NyumbaFitment?.matchAdditionals(vehicle) || [];
        this.selected = new Map();
        this.scene = null;
        this.media = null;
        this.renderShell();
        this.loadMedia();
    }

    CarAngleTour.prototype.renderShell = function () {
        this.container.innerHTML = `<section class="cat-shell" tabindex="0" aria-label="Interactive vehicle inspection">
            <div class="cat-viewport" data-cat-viewport>
                <canvas data-car-scene aria-label="Procedural moving ${esc(this.vehicle.make)} ${esc(this.vehicle.model)} scene"></canvas>
                <div class="cat-photo" data-cat-photo hidden><img data-cat-image alt="${esc(this.vehicle.make + ' ' + this.vehicle.model)} photo, angle ${this.angle.replaceAll('_',' ')}"></div>
                <div class="cat-footprint" data-cat-footprint hidden aria-label="Illustrative top-down vehicle diagram"></div>
                <video class="cat-terrain-video" data-cat-video muted playsinline loop hidden></video>
                <div class="cat-hotspots" data-cat-hotspots aria-label="Vehicle zones"></div>
                <div class="cat-zone-card" data-cat-zone-card hidden></div>
                <div class="cat-photo-credit" data-cat-credit hidden></div>
                <div class="cat-vehicle-mark" aria-hidden="true">${esc(this.vehicle.make)} ${esc(this.vehicle.model)}</div>
            </div>
            <div class="cat-hud">
                <div class="cat-hud-top"><div><span class="cat-kicker">MODEL INSPECTION</span><strong>${esc(this.vehicle.region)} / ${esc(this.vehicle.powertrain)}</strong></div>
                    <button type="button" data-cat-hotspots-toggle aria-pressed="true">Hotspots On</button>
                    <button type="button" data-cat-quote-open>Request quote</button>
                </div>
                <div class="cat-angle-rail" role="group" aria-label="Camera angle">
                    ${angleLabels.map((angle,index) => `<button type="button" data-cat-angle="${angle}" aria-pressed="${index===0}"><span>${String(index+1).padStart(2,'0')}</span>${angle.replaceAll('_',' ')}</button>`).join('')}
                </div>
                <div class="cat-hud-bottom"><div class="cat-zone-chips" data-cat-zone-chips></div>
                    <div class="cat-hud-controls"><button type="button" data-cat-time>Day</button><button type="button" data-cat-mode>Angles</button><button type="button" data-cat-play>${reduced ? 'Play' : 'Pause'}</button></div>
                </div>
                <form class="cat-quote-form" data-cat-quote-form hidden>
                    <label>Name<input name="customerName" autocomplete="name" required maxlength="120"></label>
                    <label>Phone<input name="phone" type="tel" autocomplete="tel" required maxlength="60"></label>
                    <label>Email<input name="email" type="email" autocomplete="email" maxlength="120"></label>
                    <button type="submit">Send quote request</button><button type="button" data-cat-quote-close>Close</button>
                    <p data-cat-quote-status role="status"></p>
                </form>
                <p class="cat-key-help">Keys: ← / → change angle · 1–9 select · H hotspots · Space play</p>
            </div>
        </section>`;
        const canvas = this.container.querySelector('[data-car-scene]');
        this.scene = new global.CarSceneStage(canvas, { color:this.vehicle.factoryColorHex, silhouette:this.vehicle.silhouette, condition:this.vehicle.scenes[0] || 'city', time:this.time, isElectric:this.vehicle.isElectric, isCommercial:this.vehicle.isCommercial, playing:!reduced });
        canvas._scene = this.scene;
        this.bind();
        this.updateAngle();
        this.renderHotspots();
    };

    CarAngleTour.prototype.loadMedia = async function () {
        if (!global.NyumbaMedia) return;
        const data = await global.NyumbaMedia.load();
        this.media = { car:data.vehicles[this.vehicle.slug] || {}, terrain:data.terrains };
        if (this.media.car.model3dUrl) this.loadModelViewer(this.media.car.model3dUrl);
        this.updateAngle();
        this.updateVideo();
    };

    CarAngleTour.prototype.loadModelViewer = async function (url) {
        try {
            // Google model-viewer is loaded only when a real GLB URL is present; no Spline embed is used.
            if (!customElements.get('model-viewer')) await import('https://cdn.jsdelivr.net/npm/@google/model-viewer@4.0.0/dist/model-viewer.min.js');
            const viewer=document.createElement('model-viewer');
            viewer.setAttribute('src',url);viewer.setAttribute('alt',`${this.vehicle.make} ${this.vehicle.model} 3D model`);viewer.setAttribute('camera-controls','');viewer.setAttribute('interaction-prompt','none');viewer.setAttribute('shadow-intensity','0');
            viewer.className='cat-model-viewer';
            this.container.querySelector('[data-cat-viewport]').appendChild(viewer);
            this.modelViewer=viewer;
            this.updateAngle();
        } catch (_) { this.modelViewer=null; }
    };

    CarAngleTour.prototype.bind = function () {
        this.container.querySelectorAll('[data-cat-angle]').forEach((button) => button.addEventListener('click', () => this.setAngle(button.dataset.catAngle)));
        this.container.querySelector('[data-cat-hotspots-toggle]').addEventListener('click', (event) => { this.hotspots = !this.hotspots; event.currentTarget.setAttribute('aria-pressed',String(this.hotspots)); this.renderHotspots(); });
        this.container.querySelector('[data-cat-time]').addEventListener('click', (event) => { this.time = this.time === 'day' ? 'night' : 'day'; event.currentTarget.textContent = this.time === 'day' ? 'Day' : 'Night'; this.scene?.setTime(this.time); this.updateVideo(); });
        this.container.querySelector('[data-cat-mode]').addEventListener('click', (event) => {
            const modes=this.modelViewer?['angles','reel','model']:['angles','reel'];
            this.mode=modes[(modes.indexOf(this.mode)+1)%modes.length];
            event.currentTarget.textContent=this.mode==='angles'?'Angles':this.mode==='reel'?'Driving Reel':'3D Model';
            this.updateAngle();this.updateVideo();
        });
        this.container.querySelector('[data-cat-play]').addEventListener('click', (event) => {
            const play=event.currentTarget.textContent==='Play';event.currentTarget.textContent=play?'Pause':'Play';
            const video=this.container.querySelector('[data-cat-video]');
            if(video&&!video.hidden){this.scene?.setPlaying(false);this.videoWantsPlay=play;video.dataset.autoplay=String(play);if(play)video.play().catch(()=>{});else video.pause();}
            else this.scene?.setPlaying(play);
        });
        this.container.querySelector('[data-cat-quote-open]').addEventListener('click', () => { const form=this.container.querySelector('[data-cat-quote-form]'); form.hidden=!form.hidden; if (!form.hidden) form.querySelector('input').focus(); });
        this.container.querySelector('[data-cat-quote-close]').addEventListener('click', () => { this.container.querySelector('[data-cat-quote-form]').hidden=true; });
        this.container.querySelector('[data-cat-quote-form]').addEventListener('submit', (event) => this.submitQuote(event));
        this.container.querySelector('[data-cat-viewport]').addEventListener('click', (event) => {
            const pin=event.target.closest('[data-cat-zone]');
            if (pin) this.selectZone(pin.dataset.catZone);
        });
        this.container.addEventListener('keydown', (event) => {
            if (event.target.matches('input,textarea,select')) return;
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); const next=(angleLabels.indexOf(this.angle)+(event.key==='ArrowRight'?1:-1)+angleLabels.length)%angleLabels.length; this.setAngle(angleLabels[next]); }
            else if (/^[1-9]$/.test(event.key)) this.setAngle(angleLabels[Number(event.key)-1]);
            else if (event.key.toLowerCase()==='h') { this.hotspots=!this.hotspots; this.container.querySelector('[data-cat-hotspots-toggle]').setAttribute('aria-pressed',String(this.hotspots)); this.renderHotspots(); }
            else if (event.code==='Space'&&!event.target.closest('button,a')) { event.preventDefault(); this.container.querySelector('[data-cat-play]').click(); }
        });
        this.visibilityHandler=()=>{
            const video=this.container.querySelector('[data-cat-video]');
            if(document.hidden)video.pause();
            else if(video.dataset.autoplay==='true')video.play().catch(()=>{});
        };
        document.addEventListener('visibilitychange',this.visibilityHandler);
    };

    CarAngleTour.prototype.setAngle = function (angle) {
        if (!angleLabels.includes(angle)) return;
        this.angle=angle;
        this.container.querySelectorAll('[data-cat-angle]').forEach((button)=>button.setAttribute('aria-pressed',String(button.dataset.catAngle===angle)));
        this.updateAngle();
    };

    CarAngleTour.prototype.renderCredit = function (asset, kind) {
        const credit=this.container.querySelector('[data-cat-credit]');
        if (!asset) { credit.hidden=true; credit.replaceChildren(); return; }
        const details=document.createElement('details');
        const summary=document.createElement('summary');
        summary.textContent=`${kind} credit`;
        const attribution=document.createElement('span');
        attribution.textContent=[asset.author,asset.license].filter(Boolean).join(' · ') || asset.attributionText || asset.source || 'Source details';
        details.append(summary,attribution);
        if (asset.sourceUrl) {
            const link=document.createElement('a');
            link.href=asset.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Source';
            details.append(link);
        }
        if (asset.source==='Openverse') { const note=document.createElement('small');note.textContent='Made with Openverse';details.append(note); }
        credit.replaceChildren(details);credit.hidden=false;
    };

    CarAngleTour.prototype.updateAngle = function () {
        const photo=this.container.querySelector('[data-cat-photo]');
        const image=this.container.querySelector('[data-cat-image]');
        const canvas=this.container.querySelector('[data-car-scene]');
        const footprint=this.container.querySelector('[data-cat-footprint]');
        const item=this.media?.car?.angles?.[this.angle];
        if (this.modelViewer && this.mode==='model') {
            this.modelViewer.hidden=false;
            const orbit={hero_34:'-35deg 72deg 3.6m',side_profile:'90deg 78deg 3.6m',rear_34:'145deg 72deg 3.6m',aerial_top:'0deg 0deg 4m',front_detail:'0deg 78deg 2.3m',wheel_brake:'70deg 82deg 1.5m',interior_pov:'0deg 75deg 1.8m',rear_cargo:'180deg 78deg 2m',powertrain_bay:'25deg 35deg 2.3m'};
            this.modelViewer.setAttribute('camera-orbit',orbit[this.angle]||orbit.hero_34);
            photo.hidden=true;footprint.hidden=true;canvas.hidden=true;this.container.querySelector('[data-cat-credit]').hidden=true;
            return;
        }
        if (this.modelViewer) this.modelViewer.hidden=true;
        footprint.hidden=this.angle!=='aerial_top';
        if (this.angle==='aerial_top') {
            photo.hidden=true; canvas.hidden=true;
            footprint.innerHTML=`<svg viewBox="0 0 720 360" role="img" aria-label="Illustrative top-down vehicle footprint; dimensions are not supplied"><path d="M168 98 Q195 52 270 45 L450 45 Q525 52 552 98 L570 155 L570 225 L552 265 Q525 310 450 315 L270 315 Q195 310 168 265 L150 225 L150 155 Z" fill="#EAEFF4" stroke="#00C8F0" stroke-width="3"/><path d="M244 82 L476 82 L505 130 L505 220 L476 276 L244 276 L215 220 L215 130 Z" fill="#D6DEE6" stroke="#1E232A" stroke-width="2"/><rect x="155" y="115" width="48" height="80" rx="5" fill="#1E232A"/><rect x="517" y="115" width="48" height="80" rx="5" fill="#1E232A"/><text x="360" y="345" text-anchor="middle">SCHEMATIC · DIMENSIONS NOT PROVIDED</text></svg>`;
            this.container.querySelector('[data-cat-credit]').hidden=true;
            return;
        }
        if (item?.src) {
            photo.hidden=false; image.src=item.src; image.alt=`${this.vehicle.make} ${this.vehicle.model}, ${this.angle.replaceAll('_',' ')} view`;
            canvas.hidden=true; this.scene?.setPlaying(false);
            photo.classList.remove('cat-shutter'); void photo.offsetWidth; photo.classList.add('cat-shutter');
            this.renderCredit(item,'Photo');
        } else {
            photo.hidden=true; canvas.hidden=false; this.scene?.setPlaying(!reduced); this.container.querySelector('[data-cat-credit]').hidden=true;
        }
        this.renderHotspots();
    };

    CarAngleTour.prototype.updateVideo = function () {
        const video=this.container.querySelector('[data-cat-video]');
        if (!this.media) {
            if (this.mode==='reel') { this.container.querySelector('[data-cat-photo]').hidden=true; this.container.querySelector('[data-car-scene]').hidden=false; this.scene?.setPlaying(!reduced); }
            return;
        }
        const local=this.media.car.videos?.[`${this.vehicle.scenes[0]}_${this.time}`];
        const terrain=this.media.terrain?.[`${this.vehicle.scenes[0]}_${this.time}`];
        const selected=this.mode==='reel' ? (local || terrain) : null;
        if (!selected?.src) {
            video.pause(); video.removeAttribute('src'); video.load(); video.hidden=true;
            video.dataset.autoplay='false';
            if (this.mode==='reel') { this.container.querySelector('[data-cat-photo]').hidden=true; this.container.querySelector('[data-cat-footprint]').hidden=true; this.container.querySelector('[data-car-scene]').hidden=false; this.scene?.setCondition(this.vehicle.scenes[0] || 'city'); this.scene?.setTime(this.time); this.scene?.setPlaying(!reduced); this.renderCredit(null,'Video'); }
            return;
        }
        if (video.src !== new URL(selected.src,location.href).href) { video.src=selected.src; video.poster=selected.poster || ''; video.load(); }
        this.container.querySelector('[data-cat-photo]').hidden=true;
        this.container.querySelector('[data-cat-footprint]').hidden=true;
        this.container.querySelector('[data-car-scene]').hidden=true;
        video.hidden=false;
        video.dataset.autoplay=String(this.videoWantsPlay);
        if (this.videoWantsPlay) video.play().catch(()=>{});
        this.scene?.setPlaying(false);
        this.renderCredit(selected,'Video');
    };

    CarAngleTour.prototype.zoneItems = function (zone) {
        return [...this.parts,...this.additionals].filter((item)=>categoryFor(item)===zone.id);
    };

    CarAngleTour.prototype.renderHotspots = function () {
        const pins=this.container.querySelector('[data-cat-hotspots]');
        const chipHost=this.container.querySelector('[data-cat-zone-chips]');
        pins.innerHTML=this.hotspots ? zones.map((zone,index)=>`<button type="button" data-cat-zone="${zone.id}" style="--pin-x:${zone.x}%;--pin-y:${zone.y}%" aria-label="Inspect ${esc(zone.label)}"><span>${String(index+1).padStart(2,'0')}</span></button>`).join('') : '';
        chipHost.innerHTML=zones.map((zone)=>`<button type="button" class="${this.activeZone===zone.id?'active':''}" data-cat-chip="${zone.id}">${esc(zone.label)}</button>`).join('');
        chipHost.querySelectorAll('[data-cat-chip]').forEach((button)=>button.addEventListener('click',()=>this.selectZone(button.dataset.catChip)));
    };

    CarAngleTour.prototype.selectZone = function (id) {
        const zone=zones.find((item)=>item.id===id); if (!zone) return;
        this.activeZone=id;
        const items=this.zoneItems(zone);
        const card=this.container.querySelector('[data-cat-zone-card]');
        card.hidden=false;
        card.innerHTML=`<div class="cat-zone-card-head"><span>${esc(zone.label)}</span><button type="button" data-cat-zone-close aria-label="Close zone details">Close</button></div>${items.length ? items.map((item)=>`<div class="cat-zone-item"><div><strong>${esc(item.name)}</strong><small>${esc(item.oem||item.sku)} · ${esc(item.source)}</small></div><span>Ksh ${Number(item.estimatedPrice).toLocaleString('en-KE')}</span><button type="button" data-cat-add="${esc(item.id)}">Add to quote</button></div>`).join('') : '<p>No catalog entry is listed for this zone.</p>'}`;
        card.querySelector('[data-cat-zone-close]').addEventListener('click',()=>{card.hidden=true; this.activeZone=''; this.renderHotspots();});
        card.querySelectorAll('[data-cat-add]').forEach((button)=>button.addEventListener('click',()=>{
            const item=items.find((candidate)=>candidate.id===button.dataset.catAdd); if (!item) return;
            this.selected.set(item.id,item); button.textContent='Added'; button.disabled=true;
            card.querySelector('[data-cat-zone-close]').insertAdjacentHTML('beforebegin',`<small class="cat-added-note">${this.selected.size} catalog item${this.selected.size===1?'':'s'} in this quote request.</small>`);
        }));
        this.renderHotspots();
    };

    CarAngleTour.prototype.submitQuote = async function (event) {
        event.preventDefault();
        const form=event.currentTarget; const status=form.querySelector('[data-cat-quote-status]');
        const values=Object.fromEntries(new FormData(form).entries());
        const items=[...this.selected.values()];
        const notes=`Vehicle: ${this.vehicle.make} ${this.vehicle.model} (${this.vehicle.region}). Catalog estimate items: ${items.map((item)=>`${item.name} [${item.oem||item.sku}] Ksh ${Number(item.estimatedPrice).toLocaleString('en-KE')}`).join('; ') || 'vehicle fitment request'}. Catalog estimates only; supplier fitment, price and availability require confirmation.`;
        const submit=form.querySelector('[type="submit"]'); submit.disabled=true; status.textContent='Sending request…';
        try {
            const response=await fetch('/api/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'quote',customerName:values.customerName,phone:values.phone,email:values.email,notes,vehicle:{make:this.vehicle.make,model:this.vehicle.model,region:this.vehicle.region},items:items.map((item)=>({id:item.id,name:item.name,reference:item.oem||item.sku,estimatedPrice:item.estimatedPrice}))})});
            const payload=await response.json(); if (!response.ok) throw new Error(payload.error || 'Could not send request.');
            status.textContent=`Request ${payload.request?.id || 'received'} sent.`; this.selected.clear();
        } catch (error) { status.textContent=`${error.message} Start the local server, then retry.`; }
        finally { submit.disabled=false; }
    };

    CarAngleTour.prototype.destroy = function () { this.scene?.stop(); this.scene?.observer?.disconnect(); if(this.visibilityHandler)document.removeEventListener('visibilitychange',this.visibilityHandler); this.container.replaceChildren(); };
    global.CarAngleTour = CarAngleTour;
})(window);
