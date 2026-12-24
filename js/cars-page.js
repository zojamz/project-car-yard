(function () {
    'use strict';

    const fleet = window.NyumbaFleet ? window.NyumbaFleet.all : [];
    const PAGE_SIZE = 24;
    let page = 1;
    let region = 'all';
    let globalCondition = 'auto';
    let globalTime = 'auto';
    let globalMotion = true;
    let detailVehicle = null;
    let activeDetailTab = 'parts';

    const qs = new URLSearchParams(location.search);
    region = qs.get('region') || 'all';

    const regionNames = {
        all:'All (343)',germany:'Germany (26)',usa:'USA (36)',japan:'Japan (35)',china:'China (26)',europe:'Europe (45)','south-korea':'South Korea (25)',india:'India (25)',australia:'Australia (25)',africa:'Africa (25)','south-america':'South & Latin America (25)',eurasia:'Eurasia (25)','middle-east-sea':'Middle East & SEA (25)'
    };

    function escapeHtml(value) {
        return String(value || '').replace(/[&<>"']/g, (ch) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch]));
    }

    function labelCondition(value) {
        return value.replace(/_/g,' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
    }

    function buildRegionTabs() {
        const tabs = document.getElementById('regionTabs');
        tabs.innerHTML = Object.entries(regionNames).map(([key,label]) =>
            `<button type="button" class="${region===key?'active':''}" data-region="${key}">${label}</button>`
        ).join('');
        tabs.querySelectorAll('button').forEach((button) => button.addEventListener('click', () => {
            region=button.dataset.region; page=1;
            tabs.querySelectorAll('button').forEach((item)=>item.classList.toggle('active',item===button));
            const params=new URLSearchParams(location.search);
            if(region==='all') params.delete('region'); else params.set('region',region);
            history.replaceState(null,'','./cars.html'+(params.toString()?'?'+params.toString():''));
            render();
        }));
    }

    function filteredFleet() {
        const search=document.getElementById('fleetSearch').value.trim().toLower().toLowerCase();
        const classValue=document.getElementById('classFilter').value;
        const powerValue=document.getElementById('powerFilter').value;
        const eraValue=document.getElementById('eraFilter').value;
        const sortValue=document.getElementById('sortFilter').value;
        let list=fleet.filter((vehicle)=>{
            if(region!=='all' && vehicle.region!==region) return false;
            if(classValue!=='all' && vehicle.vehicleClass!==classValue) return false;
            if(powerValue!=='all' && vehicle.powertrain!==powerValue) return false;
            if(eraValue!=='all' && vehicle.era!==eraValue) return false;
            if(search) {
                const haystack=`${vehicle.make} ${vehicle.model} ${vehicle.region} ${vehicle.country} ${vehicle.vehicleClass}`.toLower();
                if(!haystack.includes(search)) return false;
            }
            return true;
        });
        if(sortValue==='name') list.sort((a,b)=>`${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`));
        else if(sortValue==='year') list.sort((a,b)=>(b.yearLabel||'0').localeCompare(a.yearLabel||'0'));
        else list.sort((a,b)=>a.region.localeCompare(b.region)||a.make.localeCompare(b.make));
        return list;
    }

    function cardTemplate(vehicle,index) {
        const initialCondition=globalCondition==='auto'?vehicle.scenes[index%vehicle.scenes.length]:globalCondition;
        const initialTime=globalTime==='auto'?(index%2?'night':'day'):globalTime;
        const parts=window.NyumbaFitment.matchSpareParts(vehicle).length;
        const additions=window.NyumbaFitment.matchAdditionals(vehicle).length;
        return `<article class="fleet-card" data-slug="${escapeHtml(vehicle.slug)}">
            <div class="fleet-scene">
                <canvas data-car-scene data-vehicle-id="${escapeHtml(vehicle.id)}" aria-label="${escapeHtml(vehicle.make+' '+vehicle.model)} moving scene"></canvas>
                <div class="scene-controls"><button type="button" data-card-time="${initialTime==='day'?'night':'day'}">${initialTime==='day'?'Night':'Day'}</button><button type="button" data-card-motion="${globalMotion?'pause':'play'}">${globalMotion?'Pause':'Play'}</button></div>
                <div class="scene-tabs">${vehicle.scenes.map((scene)=>`<button type="button" class="${scene===initialCondition?'active':''}" data-card-condition="${scene}">${labelCondition(scene)}</button>`).join('')}</div>
                <div class="scene-progress"><span></span></div>
            </div>
            <div class="fleet-card-body">
                <h2>${escapeHtml(vehicle.make+' '+vehicle.model)}</h2>
                <div class="fleet-meta"><span>${escapeHtml(vehicle.country)}</span><span>${escapeHtml(vehicle.yearLabel||vehicle.era)}</span><span>${escapeHtml(vehicle.powertrain)}</span><span>${escapeHtml(vehicle.vehicleClass)}</span><span>${escapeHtml(initialCondition)}</span><span>${escapeHtml(initialTime)}</span></div>
                <div class="fleet-badges"><span>${parts} Parts</span><span>${additions} Additionals</span></div>
                <button type="button" class="fleet-card-action" data-inspect="${escapeHtml(vehicle.slug)}">Inspect &amp; Parts &rarr;</button>
            </div>
        </article>`;
    }

    function render() {
        const list=filteredFleet();
        const pages=Math.max(1,Math.ceil(list.length/PAGE_SIZE));
        if(page>pages) page=pages;
        const start=(page-1)*PAGE_SIZE;
        const visible=list.slice(start,start+PAGE_SIZE);
        const grid=document.getElementById('carsGrid');
        grid.innerHTML=visible.map(cardTemplate).join('');
        bindCardScenes(grid);

        const pagination=document.getElementById('carsPagination');
        pagination.innerHTML='';
        for(let i=1;i<=pages;i++){
            const button=document.createElement('button');
            button.type='button';button.textContent=i;button.className=i===page?'active':'';
            button.addEventListener('click',()=>{page=i;render();scrollTo({top:250,behavior:'smooth'});});
            pagination.appendChild(button);
        }
    }

    function bindCardScenes(root) {
        root.querySelectorAll('[data-car-scene]').forEach((canvas)=>{
            const card=canvas.closest('.fleet-card');
            const vehicle=fleet.find((item)=>item.id===canvas.dataset.vehicleId);
            const condition=card.querySelector('[data-card-condition].active')?.dataset.cardCondition||vehicle.scenes[0];
            const timeButton=card.querySelector('[data-card-time]');
            const time=timeButton.dataset.cardTime==='night'?'day':'night';
            const scene=new window.CarSceneStage(canvas,{color:vehicle.factoryColorHex,silhouette:vehicle.silhouette,condition,time,playing:globalMotion});
            canvas._scene=scene;
            card.querySelectorAll('[data-card-condition]').forEach((button)=>button.addEventListener('click',()=>{
                card.querySelectorAll('[data-card-condition]').forEach((item)=>item.classList.toggle('active',item===button));
                scene.setCondition(button.dataset.cardCondition);
            }));
            timeButton.addEventListener('click',()=>{
                const next=timeButton.dataset.cardTime;
                timeButton.textContent=next==='night'?'Night':'Day';
                timeButton.dataset.cardTime=next==='night'?'day':'night';
                scene.setTime(next==='night'?'night':'day');
            });
            card.querySelector('[data-card-motion]').addEventListener('click',(event)=>{
                const isPause=event.currentTarget.textContent==='Pause';
                event.currentTarget.textContent=isPause?'Play':'Pause';
                scene.setPlaying(!isPause);
            });
        });
        root.querySelectorAll('[data-inspect]').forEach((button)=>button.addEventListener('click',()=>openDetail(fleet.find((vehicle)=>vehicle.slug===button.dataset.inspect))));
    }

    function openDetail(vehicle) {
        if(!vehicle) return;
        detailVehicle=vehicle;
        document.getElementById('detailRegion').textContent=`${vehicle.region} / ${vehicle.country}`;
        document.getElementById('detailTitle').textContent=`${vehicle.make} ${vehicle.model}`;
        document.getElementById('fleetDetail').classList.add('open');
        renderDetailTab(activeDetailTab);
        history.replaceState(null,'','./cars.html?vehicle='+encodeURIComponent(vehicle.slug));
    }

    function renderDetailTab(tab) {
        activeDetailTab=tab;
        document.querySelectorAll('[data-detail-tab]').forEach((button)=>button.classList.toggle('active',button.dataset.detailTab===tab));
        const content=document.getElementById('fleetDetailContent');
        if(tab==='specs') {
            content.innerHTML=`<div class="fleet-detail-list">${Object.entries(detailVehicle.specs).map(([key,value])=>`<div class="fleet-detail-row"><strong>${escapeHtml(key)}</strong><span>${escapeHtml(value)}</span></div>`).join('')}<div class="fleet-detail-row"><strong>Driving conditions</strong><span>${detailVehicle.scenes.map(labelCondition).join(' / ')}</span></div></div>`;
            return;
        }
        const items=tab==='parts'?window.NyumbaFitment.matchSpareParts(detailVehicle):window.NyumbaFitment.matchAdditionals(detailVehicle);
        content.innerHTML=`<div class="fleet-detail-list">${items.map((item)=>`<div class="fleet-detail-row"><div><strong>${escapeHtml(item.name)}</strong><br><span>${escapeHtml(item.oem||item.sku)} · ${escapeHtml(item.source)}</span></div><span>Ksh ${Number(item.estimatedPrice).toLocaleString('en-KE')}</span></div>`).join('')}</div>`;
    }

    document.getElementById('detailClose').addEventListener('click',()=>{
        document.getElementById('fleetDetail').classList.remove('open');
        history.replaceState(null,'','./cars.html');
    });
    document.querySelectorAll('[data-detail-tab]').forEach((button)=>button.addEventListener('click',()=>renderDetailTab(button.dataset.detailTab)));
    ['fleetSearch','classFilter','powerFilter','eraFilter','sortFilter'].forEach((id)=>{
        document.getElementById(id).addEventListener(id==='fleetSearch'?'input':'change',()=>{page=1;render();});
    });
    document.getElementById('globalCondition').addEventListener('change',(event)=>{globalCondition=event.target.value;render();});
    document.getElementById('globalTime').addEventListener('change',(event)=>{globalTime=event.target.value;render();});
    document.getElementById('globalMotion').addEventListener('click',(event)=>{
        globalMotion=!globalMotion;
        event.currentTarget.textContent=globalMotion?'Pause Motion':'Play Motion';
        document.querySelectorAll('[data-car-scene]').forEach((canvas)=>canvas._scene?.setPlaying(globalMotion));
    });

    buildRegionTabs();
    render();

    const slug=new URLSearchParams(location.search).get('vehicle');
    if(slug) openDetail(fleet.find((vehicle)=>vehicle.slug===slug));
})();
