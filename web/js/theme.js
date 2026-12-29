try { const t = localStorage.getItem("ob.theme"); if (t) document.documentElement.dataset.theme = JSON.parse(t); } catch {}
