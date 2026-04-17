const response = require("../../../utils/response");
const models = require("../../../models/z-index");

exports.getCities = async (req, res) => {
  try {
    const { search } = req.body || {};

    // Build query - only active and non-deleted cities
    const query = {
      isActive: true,
      isDeleted: { $ne: true }
    };

    // Add search functionality if search term is provided
    if (search && search.trim() !== '') {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { state: { $regex: search, $options: "i" } },
        { country: { $regex: search, $options: "i" } }
      ];
    }

    // Fetch cities sorted by name (alphabetically)
    const cities = await models.cities
      .find(query)
      .select("_id name state country")
      .sort({ name: 1 })
      .lean();

    return response.success(
      `Found ${cities.length} active cit${cities.length === 1 ? 'y' : 'ies'} `,
      cities,
      res
    );
  } catch (err) {
    console.error("Error fetching cities:", err);
    return response.error(err, res);
  }
};

