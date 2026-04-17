const response = require('../../../utils/response');
const models = require('../../../models/z-index');

exports.saveCategoryPricing = async (req, res) => {
    try {
        let { _id, category, city, pricingType, pricingValue, isActive } = req.body;
        
        // For super admin: city can be null (all cities) or a specific city
        // For sub admin: city must be one of their assigned cities (cannot be null)
        if (req.adminRole !== 'superAdmin') {
            // Sub admin: city must be in their assigned cities, cannot be null
            if (!city || city === 'null' || city === 'undefined') {
                return response.badRequest(res, "Sub admins must assign a city to category pricing");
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

        // Validate category exists
        const categoryExists = await models.categories.findOne({ _id: category });
        if (!categoryExists) {
            return response.badRequest(res, "Invalid category");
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

        // Validate pricing value
        if (pricingValue < 0) {
            return response.badRequest(res, "Pricing value cannot be negative");
        }
        if (pricingType === 'percentage' && pricingValue > 100) {
            return response.badRequest(res, "Percentage cannot exceed 100");
        }

        let obj = { 
            category,
            city: city || null,
            pricingType,
            pricingValue,
            isActive: isActive !== undefined ? isActive : true
        };
        
        if (_id == null || _id == '') {
            // Create new category pricing
            // Check if pricing already exists for this category and city combination
            const existingPricing = await models.categoryPricing.findOne({
                category: category,
                city: city || null
            });
            
            if (existingPricing) {
                return response.badRequest(res, "Pricing already exists for this category and city combination");
            }

            let result = await models.categoryPricing.create(obj);
            const populatedPricing = await models.categoryPricing.findById(result._id)
                .populate('category', 'name')
                .populate('city', 'name state country');
            return response.success('Category pricing created', populatedPricing, res);
        } else {
            // Update existing category pricing
            // Check if admin has access to this pricing
            let query = { _id: _id };
            if (req.adminRole !== 'superAdmin') {
                // Sub admin: can only edit pricing for their cities or all-city pricing
                if (req.adminCities && req.adminCities.length > 0) {
                    query.$or = [
                        { city: { $in: req.adminCities } },
                        { city: null } // All-city pricing visible to all
                    ];
                } else {
                    // No cities assigned - can only see all-city pricing
                    query.city = null;
                }
            }

            const existingPricing = await models.categoryPricing.findOne(query);
            if (!existingPricing) {
                return response.badRequest(res, "Category pricing not found or access denied");
            }

            // If category or city is being changed, check for duplicates
            if (category !== existingPricing.category.toString() || 
                (city !== undefined && city !== existingPricing.city?.toString())) {
                const duplicateCheck = await models.categoryPricing.findOne({
                    category: category,
                    city: city || null,
                    _id: { $ne: _id }
                });
                
                if (duplicateCheck) {
                    return response.badRequest(res, "Pricing already exists for this category and city combination");
                }
            }

            // If city is being updated, validate it
            if (city !== undefined && city !== existingPricing.city?.toString()) {
                // Sub admin cannot change city to null or to a city they don't have access to
                if (req.adminRole !== 'superAdmin') {
                    if (!city || city === 'null' || city === 'undefined') {
                        return response.badRequest(res, "Sub admins cannot set pricing to all cities");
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

            let result = await models.categoryPricing.findByIdAndUpdate(_id, obj, { new: true })
                .populate('category', 'name')
                .populate('city', 'name state country');
            if (result) {
                return response.success('Category pricing updated!', result, res);
            } else {
                return response.badRequest(res, 'Unable to update pricing!');
            }
        }
    } catch (err) {
        if (err.code === 11000) {
            return response.badRequest(res, "Pricing already exists for this category and city combination");
        }
        return response.error(err, res);
    }
};

exports.getCategoryPricing = async (req, res) => {
    try {
        const { search, page, limit, category, city } = req.body;
        let query = {};

        // Filter banners based on admin role and city assignment
        if (req.adminRole === 'superAdmin') {
            // Super admin: if city is selected, show pricing for that city + all-city pricing
            // If no city selected, show all pricing
            if (req.adminCities && req.adminCities.length > 0) {
                const selectedCity = req.adminCities[0];
                query.$or = [
                    { city: selectedCity },
                    { city: null } // All-city pricing
                ];
            }
            // If no city selected (req.adminCities is empty), show all pricing (no filter)
        } else {
            // Sub admin: show pricing for their assigned cities + all-city pricing
            if (req.adminCities && req.adminCities.length > 0) {
                query.$or = [
                    { city: { $in: req.adminCities } },
                    { city: null } // All-city pricing visible to all
                ];
            } else {
                // No cities assigned - only show all-city pricing
                query.city = null;
            }
        }

        // Filter by category if provided
        if (category) {
            query.category = category;
        }

        // Filter by city if provided (for super admin)
        if (city && req.adminRole === 'superAdmin') {
            if (city === 'null' || city === null) {
                query.city = null;
            } else {
                query.city = city;
            }
        }

        if (search) {
            let searchRegex = new RegExp(search, 'i');
            query.$and = query.$and || [];
            query.$and.push({
                $or: [
                    { 'category.name': searchRegex }
                ]
            });
        }

        let data = await models.categoryPricing.paginate(query, { 
            limit: limit || 10, 
            page: page || 1, 
            sort: { createdAt: -1 },
            populate: [
                { path: 'category', select: 'name' },
                { path: 'city', select: 'name state country' }
            ]
        });
        return response.success('Category pricing list fetched!', data, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.deleteCategoryPricing = async (req, res) => {
    try {
        const { _id } = req.body;
        let query = { _id: _id };

        // Check access based on admin role
        if (req.adminRole !== 'superAdmin') {
            // Sub admin: can only delete pricing for their cities or all-city pricing
            if (req.adminCities && req.adminCities.length > 0) {
                query.$or = [
                    { city: { $in: req.adminCities } },
                    { city: null } // All-city pricing
                ];
            } else {
                // No cities assigned - can only delete all-city pricing
                query.city = null;
            }
        }

        // Check if pricing exists and admin has access
        const pricing = await models.categoryPricing.findOne(query);
        if (!pricing) {
            return response.badRequest(res, "Category pricing not found or access denied");
        }

        await models.categoryPricing.findByIdAndDelete(_id);
        return response.success('Category pricing deleted successfully!', true, res);
    } catch (err) {
        return response.error(err, res);
    }
}

