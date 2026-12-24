(function (global) {
    'use strict';
    const reduce = global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gsap = global.gsap;
    if (gsap && global.ScrollTrigger) {
        gsap.registerPlugin(global.ScrollTrigger);
        if (!reduce) {
            gsap.utils.toArray('[data-scroll-reveal]').forEach((element) => gsap.fromTo(element,{ y:18, opacity:0 },{ y:0, opacity:1, duration:.55, ease:'power2.out', scrollTrigger:{ trigger:element, start:'top 88%', once:true } }));
            gsap.utils.toArray('.stepped-horizon i').forEach((bar,index) => gsap.fromTo(bar,{ scaleY:.18 },{ scaleY:1, ease:'none', scrollTrigger:{ trigger:bar.parentElement, start:'top bottom', end:'bottom 65%', scrub:.5 }, delay:index*.008 }));
            gsap.utils.toArray('.region-ribbon-card').forEach((card,index) => gsap.fromTo(card,{ y:index%2?18:0, rotateY:index%2?4:-4 },{ y:index%2?-8:8, rotateY:index%2?-3:3, ease:'none', scrollTrigger:{ trigger:card, start:'left right', end:'right left', scrub:.7, horizontal:true } }));
        }
    } else if (!reduce && 'IntersectionObserver' in global) {
        const observer=new IntersectionObserver((entries)=>entries.forEach((entry)=>{if(entry.isIntersecting){entry.target.classList.add('is-motion-visible');observer.unobserve(entry.target);}}),{threshold:.12});
        document.querySelectorAll('[data-scroll-reveal]').forEach((element)=>observer.observe(element));
    }
    global.NyumbaMotion=Object.assign(global.NyumbaMotion||{}, { reducedMotion:reduce });
})(window);
