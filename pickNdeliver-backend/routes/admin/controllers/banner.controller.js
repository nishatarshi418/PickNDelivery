const response = require('../../../utils/response');
const models = require('../../../models/z-index');
const { uploader } = require('../../../utils/files');
const { ADMIN_PATH } = require('../../../core/constants');

exports.saveBanner = async (req, res) => {
    try {
        let { _id, title, description, isActive, city } = req.body;
        
        // For super admin: city can be null (all cities) or a specific city
        // For sub admin: city must be one of their assigned cities (cannot be null)
        if (req.adminRole !== 'superAdmin') {
            // Sub admin: city must be in their assigned cities, cannot be null
            if (!city || city === 'null' || city === 'undefined') {
                return response.badRequest(res, "Sub admins must assign a city to banners");
            }
            if (req.adminCities && req.adminCities.length > 0) {
                const cityIds = req.adminCities.map(c => c.toString());
                if (!cityIds.includes(city.toString())) {
                    return response.badRequest(res, "You don't have access to this city");
                }
            } else {
                return response.badRequest(res, "You don't have any cities assigned");
            }
        }

        // If city is provided, validate it exists and is active
        if (city && city !== 'null' && city !== 'undefined') {
            const cityExists = await models.cities.findOne({ 
                _id: city, 
                isDeleted: { $ne: true }, 
                isActive: true 
            });
            if (!cityExists) {
                return response.badRequest(res, "Invalid or inactive city");
            }
        } else {
            // Set to null for "all cities" (only for super admin)
            city = null;
        }

        let obj = { 
            title, 
            description: description || "", 
            isActive: isActive !== undefined ? isActive : true,
            city: city || null
        };
        
        if (_id == null || _id == '') {
            // Create new banner
            // Handle image upload
            if (req.file) {
                obj.image = req.file.path.split("\\").join("/");
            } else {
                return response.badRequest(res, "Banner image is required");
            }

            let result = await models.banners.create(obj);
            const populatedBanner = await models.banners.findById(result._id)
                .populate('city', 'name state country');
            return response.success('Banner created', populatedBanner, res);
        } else {
            // Update existing banner
            // Check if admin has access to this banner
            let query = { _id: _id };
            if (req.adminRole !== 'superAdmin') {
                // Sub admin: can only edit banners for their cities or all-city banners
                if (req.adminCities && req.adminCities.length > 0) {
                    query.$or = [
                        { city: { $in: req.adminCities } },
                        { city: null } // All-city banners visible to all
                    ];
                } else {
                    // No cities assigned - can only see all-city banners
                    query.city = null;
                }
            }

            const existingBanner = await models.banners.findOne(query);
            if (!existingBanner) {
                return response.badRequest(res, "Banner not found or access denied");
            }

            // Handle image upload (optional for update)
            if (req.file) {
                obj.image = req.file.path.split("\\").join("/");
            } else {
                // Keep existing image if not provided
                obj.image = existingBanner.image;
            }

            // If city is being updated, validate it
            if (city !== undefined && city !== existingBanner.city?.toString()) {
                // Sub admin cannot change city to null or to a city they don't have access to
                if (req.adminRole !== 'superAdmin') {
                    if (!city || city === 'null' || city === 'undefined') {
                        return response.badRequest(res, "Sub admins cannot set banner to all cities");
                    }
                    if (req.adminCities && req.adminCities.length > 0) {
                        const cityIds = req.adminCities.map(c => c.toString());
                        if (!cityIds.includes(city.toString())) {
                            return response.badRequest(res, "You don't have access to this city");
                        }
                    } else {
                        return response.badRequest(res, "You don't have any cities assigned");
                    }
                }
                
                if (city && city !== 'null' && city !== 'undefined') {
                    const newCityExists = await models.cities.findOne({ 
                        _id: city, 
                        isDeleted: { $ne: true }, 
                        isActive: true 
                    });
                    if (!newCityExists) {
                        return response.badRequest(res, "Invalid or inactive city");
                    }
                    obj.city = city;
                } else {
                    // Only super admin can set to null (all cities)
                    obj.city = null;
                }
            }

            let result = await models.banners.findByIdAndUpdate(_id, obj, { new: true })
                .populate('city', 'name state country');
            if (result) {
                return response.success('Banner information updated!', result, res);
            } else {
                return response.badRequest(res, 'Unable to update information!');
            }
        }
    } catch (err) {
        return response.error(err, res);
    }
};

exports.getBanners = async (req, res) => {
    try {
        const { search, page, limit } = req.body;
        let query = {};

        // Filter banners based on admin role and city assignment
        if (req.adminRole === 'superAdmin') {
            // Super admin: if city is selected, show banners for that city + all-city banners
            // If no city selected, show all banners
            if (req.adminCities && req.adminCities.length > 0) {
                const selectedCity = req.adminCities[0];
                query.$or = [
                    { city: selectedCity },
                    { city: null } // All-city banners
                ];
            }
            // If no city selected (req.adminCities is empty), show all banners (no filter)
        } else {
            // Sub admin: show banners for their assigned cities + all-city banners
            if (req.adminCities && req.adminCities.length > 0) {
                query.$or = [
                    { city: { $in: req.adminCities } },
                    { city: null } // All-city banners visible to all
                ];
            } else {
                // No cities assigned - only show all-city banners
                query.city = null;
            }
        }

        if (search) {
            let searchRegex = new RegExp(search, 'i');
            query.$and = query.$and || [];
            query.$and.push({
                $or: [
                    { title: searchRegex },
                    { description: searchRegex }
                ]
            });
        }

        let data = await models.banners.paginate(query, { 
            limit: limit || 10, 
            page: page || 1, 
            sort: { createdAt: -1 },
            populate: { path: 'city', select: 'name state country' }
        });
        return response.success('Banner list fetched!', data, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.deleteBanner = async (req, res) => {
    try {
        const { _id } = req.body;
        let query = { _id: _id };

        // Check access based on admin role
        if (req.adminRole !== 'superAdmin') {
            // Sub admin: can only delete banners for their cities or all-city banners
            if (req.adminCities && req.adminCities.length > 0) {
                query.$or = [
                    { city: { $in: req.adminCities } },
                    { city: null } // All-city banners
                ];
            } else {
                // No cities assigned - can only delete all-city banners
                query.city = null;
            }
        }

        // Check if banner exists and admin has access
        const banner = await models.banners.findOne(query);
        if (!banner) {
            return response.badRequest(res, "Banner not found or access denied");
        }

        await models.banners.findByIdAndDelete(_id);
        return response.success('Banner deleted successfully!', true, res);
    } catch (err) {
        return response.error(err, res);
    }
}

