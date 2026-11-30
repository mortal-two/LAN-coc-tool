(function () {
  var params = new URLSearchParams(location.search);
  var role = params.get('role') || (window.cocDesktop && window.cocDesktop.role) || 'kp';
  window.COC_ROLE = ['kp', 'pl', 'ob'].indexOf(role) >= 0 ? role : 'kp';
})();
