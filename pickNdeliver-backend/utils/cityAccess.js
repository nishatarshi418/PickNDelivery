const models = require('../models/z-index');

/**
 * Get city filter query based on admin role and selected city
 * 
 * For Super Admin:
 * - If selectedCity is provided, filter by that city
 * - If no selectedCity, return empty query (all cities)
 * 
 * For Regular Admin:
 * - Only return data from their assigned cities
 * - If selectedCity is provided AND is in their assigned cities, filter by that
 * - If no selectedCity, filter by all their assigned cities
 * 
 * @param {Object} admin - The admin object with role and cities
 * @param {String} selectedCity - Optional city ID from request (header filter)
 * @returns {Object} Query filter for city
 */
const getCityFilter = (admin, selectedCity = null) => {
  // Super Admin - full access
  if (admin.role === 'superAdmin') {
    if (selectedCity) {
      return { city: selectedCity };
    }
    // No filter - return all cities
    return {};
  }
  
  // Regular Admin - restricted to assigned cities
  const adminCities = admin.cities || [];
  
  if (adminCities.length === 0) {
    // Admin has no cities assigned - return impossible query to show nothing
    return { city: { $in: [] } };
  }
  
  if (selectedCity) {
    // Check if selected city is in admin's assigned cities
    const cityIds = adminCities.map(c => c.toString());
    if (cityIds.includes(selectedCity.toString())) {
      return { city: selectedCity };
    }
    // Selected city not in admin's cities - return impossible query
    return { city: { $in: [] } };
  }
  
  // Return all admin's assigned cities
  return { city: { $in: adminCities } };
};

/**
 * Check if admin has access to a specific city
 * 
 * @param {Object} admin - The admin object with role and cities
 * @param {String} cityId - City ID to check access for
 * @returns {Boolean} Whether admin has access to the city
 */
const hasAccessToCity = (admin, cityId) => {
  if (!cityId) return true; // No city specified, allow access
  
  // Super Admin - full access
  if (admin.role === 'superAdmin') {
    return true;
  }
  
  // Regular Admin - check if city is in assigned cities
  const adminCities = admin.cities || [];
  const cityIds = adminCities.map(c => c.toString());
  return cityIds.includes(cityId.toString());
};

/**
 * Get admin with populated cities
 * 
 * @param {String} adminId - Admin ID
 * @returns {Object} Admin object with populated cities
 */
const getAdminWithCities = async (adminId) => {
  return await models.admins.findById(adminId).populate('cities', '_id name').lean();
};

/**
 * Get default city for creating new records
 * For super admin: Use selectedCity if provided, otherwise null
 * For regular admin: Use first assigned city if only one, otherwise require selection
 * 
 * @param {Object} admin - The admin object with role and cities
 * @param {String} selectedCity - Optional city ID from request
 * @returns {String|null} City ID to use
 */
const getDefaultCity = (admin, selectedCity = null) => {
  if (admin.role === 'superAdmin') {
    return selectedCity || null;
  }
  
  const adminCities = admin.cities || [];
  
  if (selectedCity && hasAccessToCity(admin, selectedCity)) {
    return selectedCity;
  }
  
  if (adminCities.length === 1) {
    return adminCities[0].toString();
  }
  
  return null;
};

module.exports = {
  getCityFilter,
  hasAccessToCity,
  getAdminWithCities,
  getDefaultCity
};

