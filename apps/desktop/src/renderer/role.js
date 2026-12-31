(function () {
  var params = new URLSearchParams(location.search);
  var role = params.get('role') || (window.cocDesktop && window.cocDesktop.role) || 'kp';
  if (['kp', 'pl', 'ob'].indexOf(role) < 0) role = 'kp';
  // Prevent remote browser visitors from manually forcing ?role=kp against a KP host
  if (!window.cocDesktop && role === 'kp') {
    var host = String((typeof location !== 'undefined' && location && location.hostname) || '').toLowerCase();
    var isLocalHost = !host || host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
    if (!isLocalHost) role = 'pl';
  }
  window.COC_ROLE = role;
})();
