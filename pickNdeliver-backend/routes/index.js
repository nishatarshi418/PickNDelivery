module.exports = [ 
  { path: '/api/admin', file: require('./admin/index') },
  { path: '/api/customer', file: require('./customer/index') },
  { path: '/api/rider', file: require('./riders/index') },
];
