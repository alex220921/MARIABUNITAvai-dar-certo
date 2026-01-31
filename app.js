/* Client-side app script with ZIP export functionality.
   Uses JSZip from esm.sh; loaded as an ES module. */
(async ()=>{
  // load HTML partials into placeholders (fixes page showing blank when partials are separated)
  const partials = [
    '/partials/header.html',
    '/partials/hero.html',
    '/partials/produtos.html',
    '/partials/sobre.html',
    '/partials/localizacao.html',
    '/partials/footer.html'
  ];
  await Promise.all(partials.map(async (path) => {
    try{
      const res = await fetch(path);
      if(!res.ok) return;
      const html = await res.text();
      document.querySelectorAll(`[data-include="${path}"]`).forEach(el => el.innerHTML = html);
    }catch(e){
      // ignore missing partials
      console.warn('partial load failed', path, e);
    }
  }));

  // dynamic import of JSZip
  const { default: JSZip } = await import('https://esm.sh/jszip@3.10.1');

  // Tombstone: header/partials/dom injection helpers moved to partial files; no DOM injection code removed here.

  // Mobile menu toggle
  const btn = document.getElementById('btnHamb');
  const mobileMenu = document.getElementById('mobileMenu');
  btn?.addEventListener('click', ()=> mobileMenu.classList.toggle('hidden'));

  // Smooth internal links - ensure offset for sticky header
  document.querySelectorAll('a[href^="#"]').forEach(a=>{
    a.addEventListener('click', (e)=>{
      const targetId = a.getAttribute('href').slice(1);
      if(!targetId) return;
      e.preventDefault();
      const el = document.getElementById(targetId);
      if(!el) return;
      const headerOffset = 80;
      const rect = el.getBoundingClientRect();
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      const targetPos = rect.top + scrollTop - headerOffset;
      window.scrollTo({ top: targetPos, behavior: 'smooth' });
      if(mobileMenu && !mobileMenu.classList.contains('hidden')) mobileMenu.classList.add('hidden');
    });
  });

  // Reveal on scroll (stagger)
  const observer = new IntersectionObserver((entries)=>{
    entries.forEach(entry=>{
      if(entry.isIntersecting){
        entry.target.classList.add('show');
        observer.unobserve(entry.target);
      }
    });
  }, {threshold: 0.12});
  document.querySelectorAll('.reveal').forEach((el)=>observer.observe(el));

  // Lazy load images
  document.addEventListener('DOMContentLoaded', ()=>{
    const lazyImages = document.querySelectorAll('img.lazy');
    const imgObserver = new IntersectionObserver((entries, obs)=>{
      entries.forEach(entry=>{
        if(entry.isIntersecting){
          const img = entry.target;
          const src = img.getAttribute('data-src');
          if(src){ img.src = src; img.removeAttribute('data-src'); }
          img.classList.remove('lazy');
          obs.unobserve(img);
        }
      });
    }, {rootMargin: "200px"});
    lazyImages.forEach(i=>imgObserver.observe(i));
  });

  /* Accessibility: focus visible for keyboard users */
  document.addEventListener('keyup', (e)=>{
    if(e.key === 'Tab') document.body.classList.add('user-is-tabbing');
  });

  /* "Como chegar" button */
  const btnDirections = document.getElementById('btn-directions');
  if(btnDirections){
    const addressQuery = encodeURIComponent('Rua Jean Emile Favre, 116 G, Ipsep, Recife, PE, 51190-450');
    btnDirections.addEventListener('click', ()=>{
      const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${addressQuery}&travelmode=driving`;
      window.open(mapsUrl, '_blank');
    });
  }

  /* Responsive iframe zoom */
  const gIframe = document.getElementById('gmaps-iframe');
  if(gIframe){
    const setIframeSrc = ()=>{
      const base = 'https://maps.google.com/maps?q=Maria%20Bunita%20Unhas%20Recife%20Rua%20Jean%20Emile%20Favre%20116%20G%20Ipsep%20Recife%20PE%2051190-450&output=embed';
      const zoom = window.innerWidth > 768 ? '&z=17' : '&z=16';
      gIframe.src = base + zoom;
    };
    setIframeSrc();
    window.addEventListener('resize', setIframeSrc);
  }

  /* ZIP export: collect common static files referenced by the page and bundle them */
  const downloadBtn = document.getElementById('btn-download-zip');
  if(downloadBtn){
    downloadBtn.addEventListener('click', async ()=>{
      downloadBtn.disabled = true;
      const zip = new JSZip();
      const toAdd = new Map();

      // Helper to normalize path and use as zip filename (strip leading '/')
      const makeName = (url)=>{
        try{
          const u = new URL(url, location.href);
          return u.pathname.replace(/^\//,'') + (u.search ? u.search : '');
        }catch(e){
          return url.replace(/^\//,'');
        }
      };

      // Gather assets from DOM: link[href], script[src], img[src|data-src], iframe[src]
      const selectors = [
        'link[rel="stylesheet"][href]',
        'script[src]',
        'img[src]',
        'img[data-src]',
        'iframe[src]',
        'a[href^="/"]'
      ];
      document.querySelectorAll(selectors.join(',')).forEach(el=>{
        const attr = el.getAttribute('href') || el.getAttribute('src') || el.getAttribute('data-src');
        if(attr){
          // ignore external absolute origins (keep same-origin)
          try{
            const u = new URL(attr, location.href);
            if(u.origin === location.origin){
              const path = u.pathname + (u.search || '');
              toAdd.set(path, u.href);
            }
          }catch(e){}
        }
      });

      // Always include index.html, partials and main assets explicitly (ensure full site package)
      const explicitFiles = [
        '/index.html',
        '/assets/styles.css',
        '/assets/app.js',
        '/partials/header.html',
        '/partials/hero.html',
        '/partials/produtos.html',
        '/partials/sobre.html',
        '/partials/localizacao.html',
        '/partials/footer.html',
        '/ChatGPT Image 31 de jan. de 2026, 13_25_43.png',
        '/323313314_1263115374235609_4388108159567751570_n (1).jpg',
        '/43bcd2dca009c70e8699af009a724e66.jpg',
        '/Gemini_Generated_Image_5djh7n5djh7n5djh (1) - Editado.png'
      ];
      explicitFiles.forEach(p => toAdd.set(p, new URL(p, location.href).href));

      // Fetch and add files to zip
      const entries = Array.from(toAdd.entries());
      for(const [path, href] of entries){
        try{
          const res = await fetch(href);
          if(!res.ok) continue;
          const contentType = res.headers.get('content-type') || '';
          // add as arrayBuffer for binary and text for text-like
          if(contentType.includes('text') || contentType.includes('json') || contentType.includes('javascript') || contentType.includes('css') || contentType.includes('html')){
            const txt = await res.text();
            zip.file(path.replace(/^\//,''), txt);
          }else{
            const buf = await res.arrayBuffer();
            zip.file(path.replace(/^\//,''), buf);
          }
        }catch(err){
          console.warn('skip', href, err);
        }
      }

      try{
        const blob = await zip.generateAsync({type:'blob'});
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'mariabunita-site.zip';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(a.href);
      }catch(e){
        alert('Erro ao gerar ZIP: ' + (e.message || e));
      }finally{
        downloadBtn.disabled = false;
      }
    });
  }
})();