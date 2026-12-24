(function (global) {
    'use strict';
    const reduce=global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fleet=global.NyumbaFleet?.all||[];
    const vehicle=fleet.find((item)=>item.region==='germany')||fleet[0];
    const canvas=document.querySelector('[data-home-scene]');
    if(!vehicle||!canvas||!global.CarSceneStage)return;
    let condition=vehicle.scenes[0]||'city';
    let time='day';
    let dataForReel=null;
    let reelTime='day';
    let reelPlaying=!reduce;
    let reelScene=null;
    let reelVisible=!('IntersectionObserver' in global);
    const reelCanvas=document.querySelector('[data-featured-reel]');
    const reelVideo=document.querySelector('[data-featured-reel-video]');
    const reelPlayButton=document.querySelector('[data-featured-reel-play]');
    const reelTimeButton=document.querySelector('[data-featured-reel-time]');
    const reelCredit=document.querySelector('[data-featured-reel-credit]');

    function updateReelMedia() {
        if(!reelCanvas||!reelVideo||!reelScene)return;
        const terrain=dataForReel?.terrains?.[`${condition}_${reelTime}`];
        if(!terrain?.src){
            reelVideo.pause();reelVideo.hidden=true;reelCanvas.hidden=false;
            reelScene.setCondition(condition);reelScene.setTime(reelTime);reelScene.setPlaying(reelPlaying);
            if(reelCredit){reelCredit.hidden=true;reelCredit.replaceChildren();}
            return;
        }
        if(reelVideo.src!==new URL(terrain.src,location.href).href){reelVideo.src=terrain.src;reelVideo.poster=terrain.poster||'';reelVideo.load();}
        reelVideo.hidden=false;reelCanvas.hidden=true;reelScene.setPlaying(false);
        if(reelCredit){
            reelCredit.replaceChildren();
            const text=document.createElement('span');
            text.textContent=[terrain.author,terrain.license].filter(Boolean).join(' · ')||terrain.attributionText||terrain.source||'Video source';
            reelCredit.append(text);
            if(terrain.sourceUrl){const link=document.createElement('a');link.href=terrain.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Source';reelCredit.append(link);}
            reelCredit.hidden=false;
        }
        if(reelPlaying&&reelVisible&&!document.hidden)reelVideo.play().catch(()=>{reelPlaying=false;reelPlayButton.textContent='Play';});
        else reelVideo.pause();
    }
    const scene=new global.CarSceneStage(canvas,{color:vehicle.factoryColorHex,silhouette:vehicle.silhouette,condition,time,isElectric:vehicle.isElectric,isCommercial:vehicle.isCommercial,playing:true});
    canvas._scene=scene;
    const label=document.querySelector('[data-home-stage-label]');
    const conditionButton=document.querySelector('[data-home-condition]');
    const timeButton=document.querySelector('[data-home-time]');
    const count=document.getElementById('heroMatchedParts');
    const cta=document.querySelector('.hero-rail-cta');
    label.textContent=`${vehicle.region.toUpperCase()} / ${vehicle.make} ${vehicle.model}`;
    conditionButton.textContent=condition.replaceAll('_',' ');
    count.textContent=String((global.NyumbaFitment?.matchSpareParts(vehicle).length||0)+(global.NyumbaFitment?.matchAdditionals(vehicle).length||0));
    cta.href=`./cars.html?vehicle=${encodeURIComponent(vehicle.slug)}`;
    conditionButton.addEventListener('click',()=>{
        const scenes=vehicle.scenes;
        condition=scenes[(scenes.indexOf(condition)+1)%scenes.length];
        conditionButton.textContent=condition.replaceAll('_',' ');
        scene.setCondition(condition);
        updateReelMedia();
    });
    timeButton.addEventListener('click',()=>{time=time==='day'?'night':'day';timeButton.textContent=time==='day'?'Day':'Night';scene.setTime(time);});
    global.NyumbaMedia?.load().then((data)=>{
        const media=data.vehicles[vehicle.slug];
        const image=media?.angles?.hero_34;
        if(!image?.src)return;
        const photo=document.querySelector('[data-home-photo]');
        const img=document.querySelector('[data-home-image]');
        photo.hidden=false;img.src=image.src;img.alt=`${vehicle.make} ${vehicle.model} flagship photograph`;
        canvas.hidden=true;scene.setPlaying(false);
        const credit=document.querySelector('[data-home-credit]');
        credit.hidden=false;
        document.querySelector('[data-home-credit-text]').textContent=`${image.author} · ${image.license}`;
        const link=document.querySelector('[data-home-credit-link]');link.href=image.sourceUrl;
    });

    if(reelCanvas){
        reelScene=new global.CarSceneStage(reelCanvas,{color:vehicle.factoryColorHex,silhouette:vehicle.silhouette,condition,time:reelTime,isElectric:vehicle.isElectric,isCommercial:vehicle.isCommercial,playing:reelPlaying});
        reelCanvas._scene=reelScene;
        if('IntersectionObserver' in global){
            const reelObserver=new IntersectionObserver((entries)=>{
                reelVisible=entries.some((entry)=>entry.isIntersecting);
                if(reelVisible)updateReelMedia();else reelVideo.pause();
            },{rootMargin:'120px 0px'});
            reelObserver.observe(reelVideo.parentElement||reelCanvas);
        }
        reelPlayButton.textContent=reelPlaying?'Pause':'Play';
        reelTimeButton.textContent='Night';
        reelPlayButton.addEventListener('click',()=>{
            reelPlaying=!reelPlaying;reelPlayButton.textContent=reelPlaying?'Pause':'Play';
            if(reelVideo&&!reelVideo.hidden){if(reelPlaying)reelVideo.play().catch(()=>{reelPlaying=false;reelPlayButton.textContent='Play';});else reelVideo.pause();}
            else reelScene.setPlaying(reelPlaying);
        });
        reelTimeButton.addEventListener('click',()=>{
            reelTime=reelTime==='day'?'night':'day';
            reelTimeButton.textContent=reelTime==='day'?'Night':'Day';
            updateReelMedia();
        });
        global.NyumbaMedia?.load().then((data)=>{
            dataForReel=data;
            updateReelMedia();
        });
        document.addEventListener('visibilitychange',()=>{if(document.hidden)reelVideo.pause();else updateReelMedia();});
    }
})(window);
