(function (global) {
    'use strict';

    const MAX_ACTIVE = 8;
    let activeCount = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function CarSceneStage(canvas, options) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.options = options || {};
        this.condition = this.options.condition || 'city';
        this.time = this.options.time || 'day';
        this.userWantsPlay = this.options.playing !== false;
        this.playing = this.userWantsPlay && !reducedMotion && !document.hidden;
        this.offset = 0;
        this.raf = 0;
        this.visible = false;
        this.last = 0;

        this.observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => this.setVisible(entry.isIntersecting));
        }, { rootMargin: '150px 0px' });
        this.observer.observe(canvas);
    }

    CarSceneStage.prototype.setVisible = function (visible) {
        this.visible = visible;
        if (visible && this.playing && activeCount < MAX_ACTIVE) this.start();
        else if (!visible) this.stop();
    };

    CarSceneStage.prototype.setCondition = function (condition) {
        this.condition = condition;
        this.draw();
    };

    CarSceneStage.prototype.setTime = function (time) {
        this.time = time;
        this.draw();
    };

    CarSceneStage.prototype.setPlaying = function (playing) {
        this.userWantsPlay = !!playing;
        this.playing = this.userWantsPlay && !document.hidden;
        if (this.playing && this.visible && activeCount < MAX_ACTIVE) this.start();
        else this.stop();
    };

    CarSceneStage.prototype.setDocumentVisible = function (visible) {
        this.playing = this.userWantsPlay && visible && !reducedMotion;
        if (this.playing && this.visible && activeCount < MAX_ACTIVE) this.start();
        else this.stop();
    };

    CarSceneStage.prototype.start = function () {
        if (this.raf) return;
        if (activeCount >= MAX_ACTIVE) return;
        activeCount++;
        this.last = performance.now();
        const tick = (now) => {
            const dt = Math.min(32, now - this.last);
            this.last = now;
            this.offset = (this.offset + dt * 0.055) % 2400;
            this.draw();
            if (this.playing && this.visible && !document.hidden) this.raf = requestAnimationFrame(tick);
            else { this.raf = 0; activeCount--; }
        };
        this.raf = requestAnimationFrame(tick);
    };

    CarSceneStage.prototype.stop = function () {
        if (this.raf) cancelAnimationFrame(this.raf);
        if (this.raf) activeCount--;
        this.raf = 0;
        this.draw();
    };

    CarSceneStage.prototype.draw = function () {
        const rect = this.canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (this.canvas.width !== Math.round(rect.width * dpr) || this.canvas.height !== Math.round(rect.height * dpr)) {
            this.canvas.width = Math.round(rect.width * dpr);
            this.canvas.height = Math.round(rect.height * dpr);
        }
        const ctx = this.ctx;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const w = rect.width, h = rect.height;
        const night = this.time === 'night';

        const sky = night ? '#11151A' : this.condition === 'desert_dunes' ? '#E6D4B5' : '#DDEAF0';
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        if (night) {
            ctx.fillStyle = '#F4F7FA';
            for (let i=0;i<18;i++) ctx.fillRect((i*83+40)%w, 20+(i*37)%Math.max(80,h*.35), 1.2, 1.2);
            ctx.beginPath();ctx.arc(w*.78,h*.18,15,0,Math.PI*2);ctx.fill();
            ctx.fillStyle='#11151A';ctx.beginPath();ctx.arc(w*.78+6,h*.18-5,13,0,Math.PI*2);ctx.fill();
        } else {
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath(); ctx.arc(w*.78,h*.18,18,0,Math.PI*2); ctx.fill();
        }

        const midY = h*.64;
        ctx.fillStyle = night ? '#202831' : '#87949D';
        if (this.condition === 'city' || this.condition === 'industrial_yard') {
            for (let i=-1;i<12;i++) {
                const x=((i*92-this.offset*.16)% (w+120)+w+120)%(w+120)-60;
                ctx.fillRect(x,h*.28+(i%3)*18,62,h*.36);
            }
        } else if (this.condition === 'suburban') {
            for (let i=-1;i<9;i++) {
                const x=((i*118-this.offset*.1)%(w+150)+w+150)%(w+150)-75;
                ctx.fillStyle=night?'#37414A':'#9AA6A9';ctx.fillRect(x,midY-40,60,42);
                ctx.beginPath();ctx.moveTo(x-7,midY-40);ctx.lineTo(x+30,midY-64);ctx.lineTo(x+67,midY-40);ctx.closePath();ctx.fill();
                ctx.fillStyle=night?'#E7C76E':'#F4F7FA';ctx.fillRect(x+10,midY-26,8,8);ctx.fillRect(x+40,midY-26,8,8);
            }
        } else if (this.condition === 'mountain_pass') {
            for(let i=-1;i<5;i++){
                const x=i*w*.28-this.offset*.08%(w*.28);
                ctx.fillStyle=night?'#29333C':'#788990';ctx.beginPath();ctx.moveTo(x,midY);ctx.lineTo(x+w*.16,midY-94-(i%2)*18);ctx.lineTo(x+w*.32,midY);ctx.closePath();ctx.fill();
                ctx.fillStyle=night?'#687783':'#EAEFF4';ctx.beginPath();ctx.moveTo(x+w*.11,midY-63);ctx.lineTo(x+w*.16,midY-94-(i%2)*18);ctx.lineTo(x+w*.21,midY-61);ctx.closePath();ctx.fill();
            }
        } else if (this.condition === 'offroad') {
            for(let i=0;i<8;i++){
                const x=(i*116-this.offset*.15)%(w+100);
                ctx.fillStyle=night?'#34413B':'#7C8B78';ctx.beginPath();ctx.moveTo(x,midY);ctx.lineTo(x+20,midY-38);ctx.lineTo(x+42,midY);ctx.fill();
                ctx.fillStyle=night?'#5A5144':'#988064';ctx.beginPath();ctx.ellipse(x+69,midY-5,16,8,0,0,Math.PI*2);ctx.fill();
            }
        } else if (this.condition === 'coastal') {
            ctx.fillStyle=night?'#18313A':'#91BAC2';
            ctx.fillRect(0,midY-28,w,35);
            ctx.fillStyle=night?'#25323A':'#D7DFD9';
            ctx.fillRect(0,midY+7,w,5);
        } else if (this.condition === 'desert_dunes') {
            ctx.fillStyle=night?'#3A342B':'#CDA878';
            ctx.beginPath(); ctx.moveTo(0,midY+12); ctx.quadraticCurveTo(w*.24,midY-42,w*.52,midY+9); ctx.quadraticCurveTo(w*.78,midY+51,w,midY-7); ctx.lineTo(w,midY+30); ctx.lineTo(0,midY+30); ctx.closePath(); ctx.fill();
        } else {
            ctx.beginPath();
            ctx.moveTo(0,midY);
            for (let x=-80;x<=w+80;x+=80) {
                const y=midY-22-Math.sin((x+this.offset*.12)/95)*28;
                ctx.lineTo(x,y);
            }
            ctx.lineTo(w,midY); ctx.closePath(); ctx.fill();
        }

        ctx.fillStyle = this.condition === 'offroad' || this.condition === 'desert_dunes' ? '#A16F45'
            : this.condition === 'coastal' ? '#8FA3A6'
            : this.condition === 'mountain_pass' ? '#5C666B'
            : this.condition === 'wet_rain' ? '#3D464D'
            : '#343B42';
        ctx.fillRect(0,midY,w,h-midY);

        ctx.strokeStyle='rgba(244,247,250,.55)';
        ctx.lineWidth=2;
        ctx.setLineDash([34,28]);
        ctx.lineDashOffset=-this.offset*.9;
        ctx.beginPath();
        ctx.moveTo(0,h*.82); ctx.lineTo(w,h*.82); ctx.stroke();
        ctx.setLineDash([]);

        if (this.condition === 'wet_rain') {
            ctx.fillStyle=night?'rgba(0,200,240,.12)':'rgba(244,247,250,.2)';
            ctx.fillRect(0,midY,w,h-midY);
            ctx.strokeStyle='rgba(244,247,250,.42)';
            ctx.lineWidth=1;
            for(let i=0;i<32;i++) {
                const x=(i*47+this.offset*.35)%w, y=(i*31+this.offset*.7)%h;
                ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-12,y+28);ctx.stroke();
            }
        }

        if (this.condition === 'offroad' || this.condition === 'desert_dunes') {
            for (let i=0;i<7;i++) {
                const puffX=(w*.12 + ((this.offset*.36+i*71)%(w*.76)));
                const puffY=h*.77+Math.sin(this.offset*.014+i)*5;
                ctx.fillStyle=`rgba(194,154,112,${.06+(i%3)*.025})`;
                ctx.beginPath();ctx.ellipse(puffX,puffY,8+i%4*2,3+i%2,0,0,Math.PI*2);ctx.fill();
            }
        }

        this.drawVehicle(ctx,w,h,night);
    };

    CarSceneStage.prototype.drawVehicle = function (ctx,w,h,night) {
        const silhouette=this.options.silhouette||'';
        const commercial=['lorry_heavy','lorry_cabover','bus_coach'].includes(silhouette);
        const pickup=silhouette==='pickup';
        const suv=['suv','suv_offroad','crossover'].includes(silhouette);
        const supercar=silhouette==='supercar';
        const vintage=silhouette==='vintage_classic';
        const luxury=silhouette==='luxury';
        const scale=Math.min(w/680,h/360);
        const carW=Math.max(170,Math.min(w*(commercial?.62:luxury?.52:.48),commercial?390:luxury?335:310))*scale;
        const carH=carW*(commercial?.37:pickup?.30:suv?.29:supercar?.20:vintage?.28:.25);
        const suspension=Math.sin(this.offset*.04)*Math.min(2.5,h*.008);
        const x=w*.5-carW*.5, y=h*.68-carH*.5+suspension;
        ctx.fillStyle='rgba(17,21,26,.28)';
        ctx.beginPath();ctx.ellipse(w*.5,h*.82,carW*.48,10,0,0,Math.PI*2);ctx.fill();

        ctx.fillStyle=this.options.color||'#C7CDD4';
        ctx.strokeStyle='#11151A';ctx.lineWidth=2;
        ctx.beginPath();
        if(commercial){
            ctx.moveTo(x+carW*.06,y+carH*.8);ctx.lineTo(x+carW*.1,y+carH*.22);ctx.lineTo(x+carW*.43,y+carH*.22);ctx.lineTo(x+carW*.48,y+carH*.48);ctx.lineTo(x+carW*.92,y+carH*.48);ctx.lineTo(x+carW*.96,y+carH*.8);
        } else if(pickup){
            ctx.moveTo(x+carW*.07,y+carH*.78);ctx.lineTo(x+carW*.16,y+carH*.36);ctx.lineTo(x+carW*.34,y+carH*.18);ctx.lineTo(x+carW*.62,y+carH*.18);ctx.lineTo(x+carW*.7,y+carH*.48);ctx.lineTo(x+carW*.91,y+carH*.48);ctx.lineTo(x+carW*.95,y+carH*.78);
        } else if(supercar){
            ctx.moveTo(x+carW*.05,y+carH*.78);ctx.lineTo(x+carW*.22,y+carH*.45);ctx.lineTo(x+carW*.37,y+carH*.24);ctx.lineTo(x+carW*.66,y+carH*.22);ctx.lineTo(x+carW*.82,y+carH*.45);ctx.lineTo(x+carW*.96,y+carH*.68);ctx.lineTo(x+carW*.94,y+carH*.8);
        } else if(vintage){
            ctx.moveTo(x+carW*.08,y+carH*.74);ctx.quadraticCurveTo(x+carW*.08,y+carH*.35,x+carW*.3,y+carH*.34);ctx.quadraticCurveTo(x+carW*.4,y+carH*.03,x+carW*.64,y+carH*.2);ctx.lineTo(x+carW*.84,y+carH*.37);ctx.quadraticCurveTo(x+carW*.94,y+carH*.45,x+carW*.95,y+carH*.75);
        } else {
            ctx.moveTo(x+carW*.08,y+carH*.72);ctx.lineTo(x+carW*.18,y+carH*(suv?.32:.35));ctx.lineTo(x+carW*.36,y+carH*(suv?.1:.12));ctx.lineTo(x+carW*.68,y+carH*(suv?.1:.12));ctx.lineTo(x+carW*.86,y+carH*.38);ctx.lineTo(x+carW*.94,y+carH*.72);
        }
        ctx.closePath();ctx.fill();ctx.stroke();

        ctx.fillStyle='#11151A';
        if(commercial){
            ctx.beginPath();ctx.moveTo(x+carW*.15,y+carH*.29);ctx.lineTo(x+carW*.39,y+carH*.29);ctx.lineTo(x+carW*.42,y+carH*.47);ctx.lineTo(x+carW*.14,y+carH*.47);ctx.closePath();ctx.fill();
        } else {
            ctx.beginPath();ctx.moveTo(x+carW*.38,y+carH*.18);ctx.lineTo(x+carW*.64,y+carH*.18);ctx.lineTo(x+carW*.78,y+carH*.38);ctx.lineTo(x+carW*.32,y+carH*.38);ctx.closePath();ctx.fill();
        }

        (commercial?[-1,0,1]:[-1,1]).forEach((side)=>{
            const cx=x+carW*(commercial?(side<0?.22:side>0?.79:.5):(side<0?.24:.76)), cy=y+carH*.72;
            ctx.fillStyle='#11151A';ctx.beginPath();ctx.arc(cx,cy,carH*.23,0,Math.PI*2);ctx.fill();
            ctx.save();ctx.translate(cx,cy);ctx.rotate(this.offset*.035);ctx.strokeStyle='#AEB7BE';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,carH*.13,0,Math.PI*2);ctx.moveTo(-carH*.13,0);ctx.lineTo(carH*.13,0);ctx.moveTo(0,-carH*.13);ctx.lineTo(0,carH*.13);ctx.stroke();ctx.restore();
        });

        if(night){
            ctx.fillStyle='#F4F7FA';
            ctx.beginPath();ctx.ellipse(x+carW*.92,y+carH*.58,4,3,0,0,Math.PI*2);ctx.fill();
            ctx.fillStyle='#E75858';ctx.beginPath();ctx.ellipse(x+carW*.1,y+carH*.58,3,4,0,0,Math.PI*2);ctx.fill();
            ctx.fillStyle='rgba(244,247,250,.14)';
            ctx.beginPath();ctx.moveTo(x+carW*.94,y+carH*.58);ctx.lineTo(w,y+carH*.18);ctx.lineTo(w,y+carH*.74);ctx.closePath();ctx.fill();
            if(this.condition==='wet_rain') { ctx.fillStyle='rgba(0,200,240,.2)';ctx.fillRect(x+carW*.72,h*.82,carW*.28,3); }
        }
    };

    document.addEventListener('visibilitychange', function () {
        document.querySelectorAll('canvas[data-car-scene]').forEach((canvas) => {
            if (canvas._scene) canvas._scene.setDocumentVisible(!document.hidden);
        });
    });

    global.CarSceneStage = CarSceneStage;
})(window);
