(function () {
  try {
    if (localStorage.getItem('ndw-theme') === 'light') {
      document.documentElement.dataset.theme = 'light';
      var themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) themeMeta.content = '#e7f1fc';
    }
  } catch (error) { /* Use the default theme when storage is unavailable. */ }
})();
