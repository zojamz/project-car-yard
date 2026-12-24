(function (global) {
    'use strict';

    const MAX_ACTIVE = 8;
    let activeCount = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hidden = document.hidden;

    function CarSceneStage(canvas, options) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.options = options || {};
        this.condition = this.options.condition || 'city';
        this.time = this.options.time || 'day';
        this.playing = this.options.playing !== false && !reducedMotion && !hidden;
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
        this.playing = playing && !reducedMotion && !document.hidden;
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

        const sky = night ? '#11151A' : this.condition === 'desert_dunes' ? '#DDE7EA' : '#DDEAF0';
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        if (night) {
            ctx.fillStyle = '#F4F7FA';
            for (let i=0;i<18;i++) ctx.fillRect((i*83+40)%w, 20+(i*37)%Math.max(80,h*.35), 1.2, 1.2);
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
        } else if (this.condition === 'coastal') {
            ctx.fillStyle=night?'#18313A':'#91BAC2';
            ctx.fillRect(0,midY-28,w,35);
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
            ctx.strokeStyle='rgba(244,247,250,.42)';
            ctx.lineWidth=1;
            for(let i=0;i<32;i++) {
                const x=(i*47+this.offset*.35)%w, y=(i*31+this.offset*.7)%h;
                ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-12,y+28);ctx.stroke();
            }
        }

        this.drawVehicle(ctx,w,h,night);
    };

    CarSceneStage.prototype.drawVehicle = function (ctx,w,h,night) {
        const scale=Math.min(w/680,h/360);
        const carW=Math.max(170,Math.min(w*.48,310))*scale;
        const carH=carW*(this.options.silhouette==='lorry_heavy'||this.options.silhouette==='lorry_cabover'||this.options.silhouette==='bus_coach'?0.38:0.25);
        const x=w*.5-carW*.5, y=h*.68-carH*.5;
        ctx.fillStyle='rgba(17,21,26,.28)';
        ctx.beginPath();ctx.ellipse(w*.5,h*.82,carW*.48,10,0,0,Math.PI*2);ctx.fill();

        ctx.fillStyle=this.options.color||'#C7CDD4';
        ctx.strokeStyle='#11151A';ctx.lineWidth=2;
        ctx.beginPath();
        ctx.moveTo(x+carW*.08,y+carH*.72);
        ctx.lineTo(x+carW*.18,y+carH*.35);
        ctx.lineTo(x+carW*.36,y+carH*.12);
        ctx.lineTo(x+carW*.68,y+carH*.12);
        ctx.lineTo(x+carW*.86,y+carH*.38);
        ctx.lineTo(x+carW*.94,y+carH*.72);
        ctx.closePath();ctx.fill();ctx.stroke();

        ctx.fillStyle='#11151A';
        ctx.beginPath();ctx.moveTo(x+carW*.38,y+carH*.18);ctx.lineTo(x+carW*.64,y+carH*.18);ctx.lineTo(x+carW*.78,y+carH*.38);ctx.lineTo(x+carW*.32,y+carH*.38);ctx.closePath();ctx.fill();

        [-1,1].forEach((side)=>{
            const cx=x+(side<0?carW*.24:carW*.76), cy=y+carH*.72;
            ctx.fillStyle='#11151A';ctx.beginPath();ctx.arc(cx,cy,carH*.23,0,Math.PI*2);ctx.fill();
            ctx.strokeStyle='#AEB7BE';ctx.lineWidth=2;ctx.beginPath();ctx.arc(cx,cy,carH*.13,0,Math.PI*2);ctx.stroke();
        });

        if(night){
            ctx.fillStyle='#F4F7FA';
            ctx.beginPath();ctx.ellipse(x+carW*.92,y+carH*.58,4,3,0,0,Math.PI*2);ctx.fill();
            ctx.fillStyle='rgba(244,247,250,.16)';
            ctx.beginPath();ctx.moveTo(x+carW*.94,y+carH*.58);ctx.lineTo(w,y+carH*.05);ctx.lineTo(w,y+carH*.75);ctx.closePath();ctx.fill();
        }
    };

    document.addEventListener('visibilitychange', function () {
        document.querySelectorAll('canvas[data-car-scene]').forEach((canvas) => {
            if (canvas._scene) canvas._scene.setPlaying(!document.hidden && canvas._scene.playing);
        });
    });

    global.CarSceneStage = CarSceneStage;
})(window);
