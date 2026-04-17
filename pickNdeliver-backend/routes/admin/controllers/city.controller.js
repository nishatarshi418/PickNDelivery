const response = require("../../../utils/response");
const models = require("../../../models/z-index");

// Get all cities with pagination
exports.getCities = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "", isActive = "" } = req.body;

    const query = { isDeleted: { $ne: true } };

    // Search by name, state, or country
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { state: { $regex: search, $options: "i" } },
        { country: { $regex: search, $options: "i" } },
      ];
    }

    // Filter by status
    if (isActive !== "") {
      query.isActive = isActive === "true" || isActive === true;
    }

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { createdAt: -1 },
      populate: { path: "createdBy", select: "name emailId" },
    };

    const cities = await models.cities.paginate(query, options);

    return response.success("Cities fetched successfully", cities, res);
  } catch (err) {
    console.error("Error fetching cities:", err);
    return response.error(err, res);
  }
};

// Get all active cities (for dropdown)
exports.getAllActiveCities = async (req, res) => {
  try {
    const cities = await models.cities
      .find({ isActive: true, isDeleted: { $ne: true } })
      .select("name state country")
      .sort({ name: 1 });

    return response.success("Cities fetched successfully", cities, res);
  } catch (err) {
    console.error("Error fetching cities:", err);
    return response.error(err, res);
  }
};

// Get single city by ID
exports.getCityById = async (req, res) => {
  try {
    const { cityId } = req.body;

    const city = await models.cities
      .findOne({ _id: cityId, isDeleted: { $ne: true } })
      .populate("createdBy", "name emailId");

    if (!city) {
      return response.badRequest(res, "City not found");
    }

    return response.success("City fetched successfully", city, res);
  } catch (err) {
    console.error("Error fetching city:", err);
    return response.error(err, res);
  }
};

// Create new city
exports.createCity = async (req, res) => {
  try {
    const { name, state, country, isActive = true } = req.body;

    // Validate required fields
    if (!name) {
      return response.badRequest(res, "City name is required");
    }

    // Check if city already exists (same name, state, country combination)
    const existingCity = await models.cities.findOne({ 
      name: { $regex: new RegExp(`^${name}$`, 'i') },
      state: state || "",
      country: country || "",
      isDeleted: { $ne: true } 
    });
    
    if (existingCity) {
      return response.badRequest(res, "This city already exists");
    }

    const cityData = {
      name,
      state: state || "",
      country: country || "",
      createdBy: req.token.id,
      isActive: typeof isActive === 'boolean' ? isActive : isActive === 'true',
    };

    const newCity = await models.cities.create(cityData);

    const cityResponse = await models.cities
      .findById(newCity._id)
      .populate("createdBy", "name emailId");

    return response.success("City created successfully", cityResponse, res);
  } catch (err) {
    console.error("Error creating city:", err);
    return response.error(err, res);
  }
};

// Update city
exports.updateCity = async (req, res) => {
  try {
    const { _id, name, state, country, isActive } = req.body;

    if (!_id) {
      return response.badRequest(res, "City ID is required");
    }

    const cityToUpdate = await models.cities.findOne({ _id, isDeleted: { $ne: true } });
    if (!cityToUpdate) {
      return response.badRequest(res, "City not found");
    }

    const updateData = {};

    if (name) {
      // Check if name is being changed and if it already exists
      if (name !== cityToUpdate.name) {
        const existingCity = await models.cities.findOne({ 
          name: { $regex: new RegExp(`^${name}$`, 'i') }, 
          isDeleted: { $ne: true }, 
          _id: { $ne: _id } 
        });
        if (existingCity) {
          return response.badRequest(res, "City with this name already exists");
        }
      }
      updateData.name = name;
    }
    if (state !== undefined) updateData.state = state;
    if (country !== undefined) updateData.country = country;
    if (typeof isActive === "boolean") updateData.isActive = isActive;

    const updatedCity = await models.cities
      .findByIdAndUpdate(_id, { $set: updateData }, { new: true })
      .populate("createdBy", "name emailId");

    return response.success("City updated successfully", updatedCity, res);
  } catch (err) {
    console.error("Error updating city:", err);
    return response.error(err, res);
  }
};

// Delete city (soft delete)
exports.deleteCity = async (req, res) => {
  try {
    const { cityId } = req.body;

    const cityToDelete = await models.cities.findOne({ _id: cityId, isDeleted: { $ne: true } });
    if (!cityToDelete) {
      return response.badRequest(res, "City not found");
    }

    // Check if any admin is assigned to this city
    const adminsWithCity = await models.admins.countDocuments({ 
      city: cityId, 
      isDeleted: { $ne: true } 
    });
    
    if (adminsWithCity > 0) {
      return response.badRequest(res, `Cannot delete city. ${adminsWithCity} admin(s) are assigned to this city.`);
    }

    await models.cities.findByIdAndUpdate(cityId, { $set: { isDeleted: true, isActive: false } });

    return response.success("City deleted successfully", true, res);
  } catch (err) {
    console.error("Error deleting city:", err);
    return response.error(err, res);
  }
};

// Update city status
exports.updateCityStatus = async (req, res) => {
  try {
    const { cityId, isActive } = req.body;

    const cityToUpdate = await models.cities.findOne({ _id: cityId, isDeleted: { $ne: true } });
    if (!cityToUpdate) {
      return response.badRequest(res, "City not found");
    }

    const updatedCity = await models.cities
      .findByIdAndUpdate(cityId, { $set: { isActive } }, { new: true });

    return response.success("City status updated successfully", updatedCity, res);
  } catch (err) {
    console.error("Error updating city status:", err);
    return response.error(err, res);
  }
};

