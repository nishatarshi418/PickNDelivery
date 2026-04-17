const response = require("../../../utils/response");
const models = require("../../../models/z-index");

exports.createVehicleType = async (req, res) => {
  try {
    let cityToAssign = null;

    // Determine city based on admin role
    if (req.adminRole === 'superAdmin') {
      // For super admin: check x-selected-city header
      const selectedCity = req.headers['x-selected-city'];
      if (selectedCity && selectedCity !== 'null' && selectedCity !== 'undefined' && selectedCity !== '') {
        // Validate city exists
        const cityExists = await models.cities.findOne({ 
          _id: selectedCity, 
          isDeleted: { $ne: true }, 
          isActive: true 
        });
        if (cityExists) {
          cityToAssign = selectedCity;
        } else {
          return response.success("Invalid city selected", null, res);
        }
      } else {
        // If "all" is selected or no city selected, store null (for all cities)
        cityToAssign = null;
      }
    } else {
      // For sub-admin: use the first city from assigned cities
      if (req.adminCities && req.adminCities.length > 0) {
        cityToAssign = req.adminCities[0]; // Use first assigned city
      } else {
        return response.success("No city assigned to this admin. Please contact super admin.", null, res);
      }
    }

    // Create vehicle type with city
    const vehicleTypeData = {
      ...req.body,
      city: cityToAssign
    };

    const vehicleType = await models.vehicleTypes.create(vehicleTypeData);
    
    // Populate city in response
    const populatedVehicleType = await models.vehicleTypes.findById(vehicleType._id)
      .populate('city', 'name state country');
    
    return response.success("Vehicle type created", populatedVehicleType, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.getVehicleTypes = async (req, res) => {
  try {
    let { page = 1, limit = 10, search = "" } = req.body;
    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { _id: -1 },
      populate: {
        path: 'city',
        select: 'name state country'
      }
    };
    
    let query = { isDeleted: false };
    
    // Add search filter if provided
    if (search) {
      query.name = { $regex: search, $options: "i" };
    }

    // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
    if (req.adminCities && req.adminCities.length > 0) {
      // Show vehicle types for selected cities + all-city vehicle types (city: null)
      query.$or = [
        { city: { $in: req.adminCities } },
        { city: null } // All-city vehicle types visible to all
      ];
    } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
      // If sub-admin has no cities, return no vehicle types
      return response.success("Vehicle types list", {
        docs: [],
        totalDocs: 0,
        limit: parseInt(limit),
        page: parseInt(page),
        totalPages: 0,
        hasNextPage: false,
        hasPrevPage: false
      }, res);
    }
    // For super admin with no city selected, show all vehicle types (no city filter)

    const result = await models.vehicleTypes.paginate(query, options);
    return response.success("Vehicle types list", result, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.getVehicleType = async (req, res) => {
  try {
    const { id } = req.body;
    let query = { _id: id, isDeleted: false };

    // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
    if (req.adminCities && req.adminCities.length > 0) {
      // Show vehicle type if it's for selected cities or all-city vehicle type (city: null)
      query.$or = [
        { city: { $in: req.adminCities } },
        { city: null } // All-city vehicle types visible to all
      ];
    } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
      return response.success("Vehicle type not found or access denied", null, res);
    }
    // For super admin with no city selected, show all vehicle types (no city filter)

    const vehicleType = await models.vehicleTypes.findOne(query)
      .populate('city', 'name state country');
    
    if (!vehicleType)
      return response.success("Vehicle type not found or access denied", null, res);
    return response.success("Vehicle type details", vehicleType, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.updateVehicleType = async (req, res) => {
  try {
    const id = req.body.id;
    delete req.body.id;

    // Check if vehicle type exists and admin has access
    let query = { _id: id, isDeleted: false };

    // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
    if (req.adminCities && req.adminCities.length > 0) {
      // Show vehicle type if it's for selected cities or all-city vehicle type (city: null)
      query.$or = [
        { city: { $in: req.adminCities } },
        { city: null } // All-city vehicle types visible to all
      ];
    } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
      return response.success("Vehicle type not found or access denied", null, res);
    }

    const existingVehicleType = await models.vehicleTypes.findOne(query);
    if (!existingVehicleType) {
      return response.success("Vehicle type not found or access denied", null, res);
    }

    // Determine city update based on admin role
    let cityToAssign = req.body.city; // If city is explicitly provided in body, use it
    if (cityToAssign === undefined) {
      // If city is not in body, determine based on admin role
      if (req.adminRole === 'superAdmin') {
        // For super admin: check x-selected-city header
        const selectedCity = req.headers['x-selected-city'];
        if (selectedCity && selectedCity !== 'null' && selectedCity !== 'undefined' && selectedCity !== '') {
          // Validate city exists
          const cityExists = await models.cities.findOne({ 
            _id: selectedCity, 
            isDeleted: { $ne: true }, 
            isActive: true 
          });
          if (cityExists) {
            cityToAssign = selectedCity;
          } else {
            return response.success("Invalid city selected", null, res);
          }
        } else {
          // If "all" is selected or no city selected, store null (for all cities)
          cityToAssign = null;
        }
      } else {
        // For sub-admin: use the first city from assigned cities
        if (req.adminCities && req.adminCities.length > 0) {
          cityToAssign = req.adminCities[0]; // Use first assigned city
        } else {
          return response.success("No city assigned to this admin. Please contact super admin.", null, res);
        }
      }
    } else if (cityToAssign !== null) {
      // Validate city if provided
      const cityExists = await models.cities.findOne({ 
        _id: cityToAssign, 
        isDeleted: { $ne: true }, 
        isActive: true 
      });
      if (!cityExists) {
        return response.success("Invalid city", null, res);
      }
    }

    // Update vehicle type
    const updateData = {
      ...req.body,
      city: cityToAssign
    };

    const vehicleType = await models.vehicleTypes.findByIdAndUpdate(
      id,
      updateData,
      { new: true }
    ).populate('city', 'name state country');
    
    if (!vehicleType) {
      return response.success("Vehicle type not found", null, res);
    }
    return response.success("Vehicle type updated", vehicleType, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.deleteVehicleType = async (req, res) => {
  try {
    const { id } = req.body;
    
    // Check if vehicle type exists and admin has access
    let query = { _id: id, isDeleted: false };

    // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
    if (req.adminCities && req.adminCities.length > 0) {
      // Show vehicle type if it's for selected cities or all-city vehicle type (city: null)
      query.$or = [
        { city: { $in: req.adminCities } },
        { city: null } // All-city vehicle types visible to all
      ];
    } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
      return response.success("Vehicle type not found or access denied", null, res);
    }

    // Check if there are associated fare configurations
    const fareExists = await models.fares.findOne({
      vehicleType: id,
      isDeleted: false,
    });
    if (fareExists) {
      return response.success(
        "Cannot delete vehicle type with associated fare configurations",
        null,
        res
      );
    }

    const vehicleType = await models.vehicleTypes.findOneAndUpdate(
      query,
      { isDeleted: true },
      { new: true }
    );
    if (!vehicleType)
      return response.success("Vehicle type not found or access denied", null, res);
    return response.success("Vehicle type deleted", null, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.createFare = async (req, res) => {
  try {
    const { vehicleType, kmRanges, vulnerabilityCharge, city } = req.body;
    if (!kmRanges || !Array.isArray(kmRanges) || kmRanges.length === 0) {
      return response.success(
        "Kilometer ranges is required and must be a non-empty array",
        null,
        res
      );
    }

    if (!city) {
      return response.success(
        "City is required for fare configuration",
        null,
        res
      );
    }

    // Validate city exists and is active
    const cityExists = await models.cities.findOne({ _id: city, isDeleted: { $ne: true }, isActive: true });
    if (!cityExists) {
      return response.success(
        "Invalid or inactive city",
        null,
        res
      );
    }

    kmRanges.sort((a, b) => a.minKm - b.minKm);
    for (let i = 0; i < kmRanges.length - 1; i++) {
      if (kmRanges[i].maxKm >= kmRanges[i + 1].minKm) {
        return response.success(
          "Kilometer ranges must not overlap and must be in ascending order!",
          null,
          res
        );
      }
    }

    // Check if fare already exists for this vehicle type and city combination
    const existingFare = await models.fares.findOne({
      vehicleType,
      city,
      isDeleted: false
    });

    if (existingFare) {
      return response.success(
        "Fare configuration already exists for this vehicle type and city. Please update the existing fare instead.",
        null,
        res
      );
    }

    // Always create a new fare instead of updating existing one
    const fare = await models.fares.create({
      vehicleType,
      city,
      kmRanges,
      vulnerabilityCharge,
    });

    const populatedFare = await models.fares.findById(fare._id)
      .populate('vehicleType', 'name')
      .populate('city', 'name state country');

    return response.success("Fare config created successfully", populatedFare, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.getFares = async (req, res) => {
  try {
    let { type } = req.body;
    let query = { isDeleted: false };
    
    if (type) {
      query.vehicleType = type;
    }

    // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
    if (req.adminCities && req.adminCities.length > 0) {
      // Show fares for selected cities + all-city fares (city: null)
      query.$or = [
        { city: { $in: req.adminCities } },
        { city: null } // All-city fares visible to all
      ];
    } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
      // If sub-admin has no cities, return no fares
      return response.success("Fares list", [], res);
    }

    const result = await models.fares.find(query)
      .populate('vehicleType', 'name')
      .populate('city', 'name state country')
      .sort({ createdAt: -1 });
    
    return response.success("Fares list", result, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.getFare = async (req, res) => {
  try {
    const { _id } = req.body;
    let query = { _id: _id, isDeleted: false };

    // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
    if (req.adminCities && req.adminCities.length > 0) {
      // Show fare if it's for selected cities or all-city fare (city: null)
      query.$or = [
        { city: { $in: req.adminCities } },
        { city: null } // All-city fares visible to all
      ];
    } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
      return response.success("Fare not found or access denied", null, res);
    }

    const fare = await models.fares
      .findOne(query)
      .populate("vehicleType", 'name')
      .populate('city', 'name state country');
    
    if (!fare) return response.success("Fare not found or access denied", null, res);
    return response.success("Fare details!", fare, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.updateFare = async (req, res) => {
  try {
    const { _id, kmRanges, vulnerabilityCharge, vehicleType, city, extraDetails } =
      req.body;

    let query = { _id: _id, isDeleted: false };

    // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
    if (req.adminCities && req.adminCities.length > 0) {
      // Show fare if it's for selected cities or all-city fare (city: null)
      query.$or = [
        { city: { $in: req.adminCities } },
        { city: null } // All-city fares visible to all
      ];
    } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
      return response.success("Fare config not found or access denied", null, res);
    }

    // Check if fare exists and admin has access
    const existingFare = await models.fares.findOne(query);
    if (!existingFare) {
      return response.success("Fare config not found or access denied", null, res);
    }

    // If city is being updated, validate it
    if (city) {
      const cityExists = await models.cities.findOne({ _id: city, isDeleted: { $ne: true }, isActive: true });
      if (!cityExists) {
        return response.success(
          "Invalid or inactive city",
          null,
          res
        );
      }
    }

    if (kmRanges && Array.isArray(kmRanges) && kmRanges.length > 0) {
      kmRanges.sort((a, b) => a.minKm - b.minKm);
      for (let i = 0; i < kmRanges.length - 1; i++) {
        if (kmRanges[i].maxKm >= kmRanges[i + 1].minKm) {
          return response.success(
            "Kilometer Ranges must not overlap and must be in ascending order",
            null,
            res
          );
        }
      }
    }
    
    let updateData = {
      kmRanges,
      vulnerabilityCharge,
      vehicleType,
      extraDetails,
    };
    
    // Only update city if provided
    if (city) {
      updateData.city = city;
    }

    const fare = await models.fares.findOneAndUpdate(
      query,
      updateData,
      { new: true }
    )
      .populate('vehicleType', 'name')
      .populate('city', 'name state country');
    
    if (!fare) return response.success("Fare config not found", null, res);
    return response.success("Fare config updated", fare, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.deleteFare = async (req, res) => {
  try {
    const { _id } = req.body;
    let query = { _id: _id, isDeleted: false };

    // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
    if (req.adminCities && req.adminCities.length > 0) {
      // Show fare if it's for selected cities or all-city fare (city: null)
      query.$or = [
        { city: { $in: req.adminCities } },
        { city: null } // All-city fares visible to all
      ];
    } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
      return response.success("Fare config not found or access denied", null, res);
    }

    // Check if fare exists and admin has access
    const fare = await models.fares.findOne(query);
    if (!fare) {
      return response.success("Fare config not found or access denied", null, res);
    }

    await models.fares.findByIdAndUpdate(_id, { isDeleted: true }, { new: true });
    return response.success("Fare config deleted", true, res);
  } catch (err) {
    return response.error(err, res);
  }
};
