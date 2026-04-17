const response = require("../../../utils/response");
const models = require("../../../models/z-index");
const Joi = require("joi");


exports.getCategories = async (req, res) => {
    try {
        let query = { isDeleted: false };

        // Get customer's city - prefer req.city from middleware, otherwise fetch from token
        let customerCity = null;
        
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

        // Filter categories by city: show city-specific ones or all-city ones (city: null)
        if (customerCity) {
            // Customer has a city assigned - show categories for their city + all-city categories
            query.$or = [
                { city: customerCity },
                { city: null } // All-city categories visible to all
            ];
        } else {
            // If customer has no city assigned, show only all-city categories
            query.city = null;
        }

        const result = await models.categories.find(query)
            .populate('city', 'name state country')
            .sort({ name: 1 })
            .lean();
        
        return response.success('Categories list', result, res);
    } catch (err) {
        return response.error(err, res);
    }
};