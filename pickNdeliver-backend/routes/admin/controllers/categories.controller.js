const response = require('../../../utils/response');
const models = require('../../../models/z-index');

exports.createCategory = async (req, res) => {
    try {
        const { name } = req.body;
        if (!name) {
            return response.success('Category name is required', null, res);
        }
        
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

        // Create category with city
        const categoryData = {
            name,
            city: cityToAssign
        };
        
        const category = await models.categories.create(categoryData);
        
        // Populate city in response
        const populatedCategory = await models.categories.findById(category._id)
            .populate('city', 'name state country');
        
        return response.success('Category created', populatedCategory, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.getCategories = async (req, res) => {
    try {
        let { page = 1, limit = 10, search = '' } = req.body;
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
            query.name = { $regex: search, $options: 'i' };
        }

        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            // Show categories for selected cities + all-city categories (city: null)
            query.$or = [
                { city: { $in: req.adminCities } },
                { city: null } // All-city categories visible to all
            ];
        } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
            // If sub-admin has no cities, return no categories
            return response.success('Categories list', {
                docs: [],
                totalDocs: 0,
                limit: parseInt(limit),
                page: parseInt(page),
                totalPages: 0,
                hasNextPage: false,
                hasPrevPage: false
            }, res);
        }
        // For super admin with no city selected, show all categories (no city filter)

        const result = await models.categories.paginate(query, options);
        return response.success('Categories list', result, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.getAllCategories = async (req, res) => {
    try {
        let query = { isDeleted: false };

        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            // Show categories for selected cities + all-city categories (city: null)
            query.$or = [
                { city: { $in: req.adminCities } },
                { city: null } // All-city categories visible to all
            ];
        } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
            // If sub-admin has no cities, return empty array
            return response.success('Categories list', [], res);
        }
        // For super admin with no city selected, show all categories (no city filter)

        const result = await models.categories.find(query)
            .populate('city', 'name state country')
            .sort({ name: 1 });
        return response.success('Categories list', result, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.getCategory = async (req, res) => {
    try {
        const { id } = req.body;
        let query = { _id: id, isDeleted: false };

        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            // Show category if it's for selected cities or all-city category (city: null)
            query.$or = [
                { city: { $in: req.adminCities } },
                { city: null } // All-city categories visible to all
            ];
        } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
            return response.success('Category not found or access denied', null, res);
        }
        // For super admin with no city selected, show all categories (no city filter)

        const category = await models.categories.findOne(query)
            .populate('city', 'name state country');
        
        if (!category) return response.success('Category not found or access denied', null, res);
        return response.success('Category details', category, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.updateCategory = async (req, res) => {
    try {
        const { _id, name } = req.body;
        if (!name) {
            return response.success('Category name is required', null, res);
        }

        // Check if category exists and admin has access
        let query = { _id: _id, isDeleted: false };

        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            // Show category if it's for selected cities or all-city category (city: null)
            query.$or = [
                { city: { $in: req.adminCities } },
                { city: null } // All-city categories visible to all
            ];
        } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
            return response.success('Category not found or access denied', null, res);
        }

        const existingCategory = await models.categories.findOne(query);
        if (!existingCategory) {
            return response.success('Category not found or access denied', null, res);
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

        // Update category
        const updateData = {
            name,
            city: cityToAssign
        };

        const category = await models.categories.findOneAndUpdate(
            query,
            updateData,
            { new: true }
        ).populate('city', 'name state country');
        
        if (!category) return response.success('Category not found or access denied', null, res);
        return response.success('Category updated', category, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.deleteCategory = async (req, res) => {
    try {
        const { id } = req.body;
        
        // Check if category exists and admin has access
        let query = { _id: id, isDeleted: false };

        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            // Show category if it's for selected cities or all-city category (city: null)
            query.$or = [
                { city: { $in: req.adminCities } },
                { city: null } // All-city categories visible to all
            ];
        } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
            return response.success('Category not found or access denied', null, res);
        }

        // Check if category is used in any orders or products before deleting
        // You might want to add this check based on your business logic
        // For now, we'll just soft delete
        const category = await models.categories.findOneAndUpdate(
            query,
            { isDeleted: true },
            { new: true }
        );
        
        if (!category) return response.success('Category not found or access denied', null, res);
        return response.success('Category deleted', null, res);
    } catch (err) {
        return response.error(err, res);
    }
};