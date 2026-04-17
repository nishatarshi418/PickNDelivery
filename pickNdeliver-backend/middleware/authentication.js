const jwt = require('jsonwebtoken');
const response = require('../utils/response');
const { decrypt } = require('../utils/encryptor');
const models = require('../models/z-index');

exports.isAdmin = (req, res, next) => {
  const bearerHeader = req.headers['authorization'];
  if (!bearerHeader) {
    return response.unAuthorized(res, "Authorization header is required");
  }

  const bearer = bearerHeader.split(' ');
  let token;
  try { 
    token = bearer[1];
  } catch (err) {
    console.error("Decrypt Error:", err);
    return response.unAuthorized(res, "Invalid token");
  }

  jwt.verify(token, process.env.PASSWORD_KEY, async (err, decoded) => {
    if (err) {
      console.error("JWT Verify Error:", err);
      return response.unAuthorized(res, "Invalid token");
    }
    if (decoded.type !== 'admin') {
      return response.unAuthorized(res, "Access denied for this role");
    }

    try {
      // Query allows both superAdmin and admin roles
      // isDeleted check handles cases where field doesn't exist (older records)
      const adminData = await models.admins.findOne({ 
        _id: decoded.id, 
        isActive: true, 
        isDeleted: { $ne: true } // This matches false, null, undefined, or field not existing
      }).select('name role cities').lean();
      
      if (!adminData) { return response.unAuthorized(res, "Admin not found or inactive"); }

      req.token = decoded;
      req.adminRole = adminData.role || 'admin'; // Default to 'admin' if role not set
      
      // For super admin, check if a specific city is selected from header
      if (adminData.role === 'superAdmin') {
        const selectedCity = req.headers['x-selected-city'];
        if (selectedCity && selectedCity !== 'null' && selectedCity !== 'undefined') {
          req.adminCities = [selectedCity]; // Use selected city for filtering
        } else {
          req.adminCities = []; // Empty array means no city filter (show all)
        }
      } else {
        req.adminCities = adminData.cities || []; // Sub-admin's assigned cities
      }

      next();
    } catch (err) {
      console.error("Auth Check Error:", err);
      return response.unAuthorized(res, "Unauthorized access");
    }
  });
};

// Middleware for Super Admin only (Admin Management)
exports.isSuperAdmin = (req, res, next) => {
  const bearerHeader = req.headers['authorization'];
  if (!bearerHeader) {
    return response.unAuthorized(res, "Authorization header is required");
  }

  const bearer = bearerHeader.split(' ');
  let token;
  try { 
    token = bearer[1];
  } catch (err) {
    console.error("Decrypt Error:", err);
    return response.unAuthorized(res, "Invalid token");
  }

  jwt.verify(token, process.env.PASSWORD_KEY, async (err, decoded) => {
    if (err) {
      console.error("JWT Verify Error:", err);
      return response.unAuthorized(res, "Invalid token");
    }
    if (decoded.type !== 'admin') {
      return response.unAuthorized(res, "Access denied for this role");
    }

    try {
      // isDeleted check handles cases where field doesn't exist (older records)
      const adminData = await models.admins.findOne({ 
        _id: decoded.id, 
        isActive: true, 
        isDeleted: { $ne: true } // This matches false, null, undefined, or field not existing
      }).select('name role cities').lean();
      
      if (!adminData) { return response.unAuthorized(res, "Admin not found or inactive"); }

      // Only superAdmin can access admin management routes
      if (adminData.role !== 'superAdmin') {
        return response.unAuthorized(res, "You don't have permission to access this resource");
      }

      req.token = decoded;
      req.adminRole = adminData.role;
      
      // For super admin, check if a specific city is selected from header
      const selectedCity = req.headers['x-selected-city'];
      if (selectedCity && selectedCity !== 'null' && selectedCity !== 'undefined') {
        req.adminCities = [selectedCity]; // Use selected city for filtering
      } else {
        req.adminCities = []; // Empty array means no city filter (show all)
      }

      next();
    } catch (err) {
      console.error("Auth Check Error:", err);
      return response.unAuthorized(res, "Unauthorized access");
    }
  });
};

exports.  isCustomer = (req, res, next) => {
  const bearerHeader = req.headers['authorization'];
  if (!bearerHeader) {
    return response.unAuthorized(res, "Authorization header is required");
  }

  const bearer = bearerHeader.split(' ');
  let token;
  try { 
    token = bearer[1];
  } catch (err) {
    console.error("Decrypt Error:", err);
    return response.unAuthorized(res, "Invalid token");
  }

  jwt.verify(token, process.env.PASSWORD_KEY, async (err, decoded) => {
    if (err) {
      console.error("JWT Verify Error:", err);
      return response.unAuthorized(res, "Invalid token");
    }

    try {
      const customerData = await models.customers.findOne({ _id: decoded.id, isActive: true, isDeleted: false }).select('name mobile emailId city').lean();
      if (!customerData) { return response.unAuthorized(res, "Customer not found or inactive"); }

      req.token = decoded;
      req.city=customerData.city
      next();
      

    } catch (err) {
      console.error("Auth Check Error:", err);
      return response.unAuthorized(res, "Unauthorized access");
    }
  });
};

exports.isRider = (req, res, next) => {
  const bearerHeader = req.headers['authorization'];
  if (!bearerHeader) {
    return response.unAuthorized(res, "Authorization header is required");
  }

  const bearer = bearerHeader.split(' ');
  let token;
  try { 
    token = bearer[1];
  } catch (err) {
    console.error("Decrypt Error:", err);
    return response.unAuthorized(res, "Invalid token");
  }

  jwt.verify(token, process.env.PASSWORD_KEY, async (err, decoded) => {
    if (err) {
      console.error("JWT Verify Error:", err);
      return response.unAuthorized(res, "Invalid token");
    }

    try {
      const riderData = await models.riders.findOne({ _id: decoded.id, isActive: true ,isVerified:true}).select('name mobile').lean();
      if (!riderData) { return response.unAuthorized(res, "Customer not found or inactive"); }

      req.user = decoded;
      next();

    } catch (err) {
      console.error("Auth Check Error:", err);
      return response.unAuthorized(res, "Unauthorized access");
    }
  });
};