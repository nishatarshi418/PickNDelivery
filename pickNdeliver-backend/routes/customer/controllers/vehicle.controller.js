const response = require("../../../utils/response");
const models = require("../../../models/z-index");

const getDistance = (lat1, lon1, lat2, lon2) => {
  const toRad = (value) => (value * Math.PI) / 180;

  const R = 6371; // Radius of the Earth in kilometers
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c; // Distance in kilometers
  return distance;
};

exports.getVehicleTypes = async (req, res) => {
  try {
    let { search = "" } = req.body || {};

    let query = { isDeleted: false };

    // Add search filter if provided
    if (search) {
      query.name = { $regex: search, $options: "i" };
    }

    // Get customer's city - prefer req.city from middleware, otherwise fetch from token
    let customerCity = req.city;
    
    // First check if req.city is set by isCustomer middleware
    if (req.city) {
      customerCity = req.city;
    } else if (req.token && req.token.id) {
      // If not set by middleware, fetch from database
      const customerData = await models.customers.findById(req.token.id).select('city').lean();
      if (customerData && customerData.city) {
        customerCity = customerData.city;
      }
    }

    // Filter vehicle types by city: show city-specific ones or all-city ones (city: null)
    if (customerCity) {
      // Customer has a city assigned - show vehicle types for their city + all-city types
      query.$or = [
        { city: customerCity },
        { city: null } // All-city vehicle types visible to all
      ];
    } else {
      // If customer has no city assigned, show only all-city vehicle types
      query.city = null;
    }

    const result = await models.vehicleTypes.find(query)
      .populate('city', 'name state country')
      .sort({ createdAt: -1 });

    // Attach fare information for each vehicle type
    for (let i = 0; i < result.length; i++) {
      const vehicleTypeId = result[i]._id;
      // Find fare for this vehicle type and customer's city (prioritize city-specific, fallback to all-city)
      let fareQuery = { vehicleType: vehicleTypeId, isDeleted: false };
      if (customerCity) {
        // First try to find city-specific fare, then fallback to all-city fare
        let fare = await models.fares.findOne({
          vehicleType: vehicleTypeId,
          city: customerCity,
          isDeleted: false
        }).select("_id vehicleType kmRanges vulnerabilityCharge city");
        
        // If no city-specific fare, try all-city fare
        if (!fare) {
          fare = await models.fares.findOne({
            vehicleType: vehicleTypeId,
            city: null,
            isDeleted: false
          }).select("_id vehicleType kmRanges vulnerabilityCharge city");
        }
        
        result[i] = { ...result[i]._doc, fare: fare || null };
      } else {
        // No customer city - only show all-city fares
        const fare = await models.fares.findOne({
          vehicleType: vehicleTypeId,
          city: null,
          isDeleted: false
        }).select("_id vehicleType kmRanges vulnerabilityCharge city");
        result[i] = { ...result[i]._doc, fare: fare || null };
      }
    }

    return response.success("Vehicle types list", result, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.getDistanceBetweenTwoCoordinates = async (req, res) => {
  try {
    const { lat1, lon1, lat2, lon2 } = req.body || {};

    if (!lat1 || !lon1 || !lat2 || !lon2) {
      return response.success("Coordinates are required", null, res);
    }
    
    const distance = getDistance(lat1, lon1, lat2, lon2);
    const roundedDistance = Math.round(distance * 100) / 100;

    return response.success("Distance between two coordinates", roundedDistance, res);
  } catch (err) {
    return response.error(err, res);
  }
};

  exports.getFareBasedOnVehicleTypeAndCordinates = async (req, res) => {
    try {
      const { vehicleTypeId, lat1, lon1, lat2, lon2 } = req.body || {};

      if (!lat1 || !lon1 || !lat2 || !lon2) {
        return response.success("Coordinates are required", null, res);
      }
      if (!vehicleTypeId) {
        return response.success("vehicleTypeId is required", null, res);
      }
      const distance = getDistance(lat1, lon1, lat2, lon2);
      
      const fareConfig = await models.fares.findOne({ vehicleType: vehicleTypeId, isDeleted: false });
      if (!fareConfig) {
        return response.success("Fare configuration not found for the given vehicle type", null, res);
      }
      const kmRanges = fareConfig.kmRanges;
      let totalFare = 0;
      for (let i = 0; i < kmRanges.length; i++) {
        if (distance <= kmRanges[i].maxKm) {
          totalFare = kmRanges[i].ratePerKm * distance;
          break;
        }
      }
      totalFare += fareConfig.vulnerabilityCharge;

      return response.success("Fare based on vehicle type and coordinates", totalFare, res);
    } catch (err) {
      return response.error(err, res);
    }
};
