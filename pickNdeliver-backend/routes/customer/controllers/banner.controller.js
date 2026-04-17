const response = require("../../../utils/response");
const models = require("../../../models/z-index");
const mongoose = require("mongoose");

// Get Banners for Customer (based on customer's city or selected city)
exports.getBanners = async (req, res) => {
  try {
    const { city, cityId } = req.body; // Accept both 'city' and 'cityId' for flexibility
    const selectedCityId = city || cityId; // Use city if provided, otherwise cityId
    const customerId = req.token?.id;
    
    let selectedCity = null;
    
    // Priority: Use city/cityId from request body if provided, otherwise use customer's city from profile
    if (selectedCityId) {
      // Convert to ObjectId if it's a string
      let cityObjectId;
      try {
        cityObjectId = mongoose.Types.ObjectId.isValid(selectedCityId) 
          ? new mongoose.Types.ObjectId(selectedCityId) 
          : selectedCityId;
      } catch (err) {
        cityObjectId = selectedCityId;
      }
      
      // Validate that the city exists and is active
      const cityDoc = await models.cities.findOne({
        _id: cityObjectId,
        isDeleted: { $ne: true },
        isActive: true
      });
      
      if (cityDoc) {
        selectedCity = cityObjectId;
      }
    } else if (customerId) {
      // If no city provided, get customer's city from profile
      const customer = await models.customers.findOne({
        _id: customerId,
        isDeleted: false
      }).select('city').lean();
      
      if (customer && customer.city) {
        selectedCity = customer.city;
      }
    }

    // Build query filter for active banners
    let query = {
      isActive: true
    };

    // Filter banners based on selected city
    if (selectedCity) {
      // Convert selectedCity to ObjectId for proper comparison
      const cityObjectId = mongoose.Types.ObjectId.isValid(selectedCity) 
        ? new mongoose.Types.ObjectId(selectedCity) 
        : selectedCity;
      
      // Show banners for selected city + all-city banners (city: null)
      query.$or = [
        { city: cityObjectId },
        { city: null } // All-city banners visible to everyone
      ];
    } else {
      // If no city selected, show only all-city banners
      query.city = null;
    }
    

    // Get banners, sorted by creation date (newest first)
    const banners = await models.banners
      .find(query)
      .populate('city', 'name state country')
      .sort({ createdAt: -1 })
      .lean();

    // Format response - include full image URL
    const formattedBanners = banners.map(banner => ({
      _id: banner._id,
      title: banner.title,
      description: banner.description || "",
      image: banner.image,
      city: banner.city ? {
        _id: banner.city._id,
        name: banner.city.name,
        state: banner.city.state || "",
        country: banner.city.country || ""
      } : null,
      createdAt: banner.createdAt,
      updatedAt: banner.updatedAt
    }));

    return response.success(
      "Banners retrieved successfully",
      formattedBanners,
      res
    );
  } catch (err) {
    console.error("Error in getBanners:", err);
    return response.error(err.message || "Failed to fetch banners", res);
  }
};

