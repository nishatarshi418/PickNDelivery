const response = require('../../../utils/response');
const models = require('../../../models/z-index');

exports.saveCustomer = async (req, res) => {
    try {
        let { _id, name, mobile, countryCode, isActive, city } = req.body;
        
        // Determine country code (use provided or default to +91)
        const finalCountryCode = countryCode || '+91';
        
        // Remove any existing country code from mobile number if present
        let cleanMobile = mobile ? String(mobile).replace(/^\+\d{1,4}/, '').trim() : '';
        
        // Combine country code with mobile number
        const fullMobileNumber = finalCountryCode + cleanMobile;
        
        let obj = { 
            name, 
            mobile: fullMobileNumber, // Store combined number
            countryCode: finalCountryCode, // Also store country code separately
            isActive,
            isVerified: true // Set as verified when created by admin
        };
        
        if (req.file != null) { 
            obj.image = req.file.path.split('\\').join('/'); 
        }
        
        // Handle city assignment
        if (city) {
            obj.city = city;
        } else if (req.adminRole !== 'superAdmin' && req.adminCities && req.adminCities.length > 0) {
            // Auto-assign admin's first city for regular admins
            obj.city = req.adminCities[0];
        }
        
        if (_id == null || _id == '') {
            // Check for existing customer with the same mobile number (combined)
            let existingCustomer = await models.customers.findOne({ mobile: fullMobileNumber });
            if (existingCustomer) {
                return response.error('Customer with this mobile no already exists', res);
            } else {
                let result = await models.customers.create(obj);
                const customer = await models.customers.findById(result._id).populate('city', 'name state country');
                return response.success('Customer created', customer, res);
            }
        } else {
            // For update, check if mobile number conflicts with another customer
            let existingCustomer = await models.customers.findOne({ 
                mobile: fullMobileNumber, 
                _id: { $ne: _id } 
            });
            if (existingCustomer) {
                return response.error('Customer with this mobile no already exists', res);
            }
            
            let result = await models.customers.findByIdAndUpdate(_id, obj, { new: true }).populate('city', 'name state country');
            if (result) {
                return response.success('Customer information updated', result, res);
            } else {
                return response.success('Unable to Update information!', null, res);
            }
        }
    } catch (err) {
        return response.error(err, res);
    }
};

exports.getCustomers = async (req, res) => {
    try {
        const { search, page, limit } = req.body;
        
        let query = { isDeleted: { $ne: true } };
        
        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            query.city = { $in: req.adminCities };
        }
        
        if (search) {
            let searchRegex = new RegExp(search, 'i');
            query.$or = [
                { name: { $regex: searchRegex } },
                { mobile: { $regex: searchRegex } }
            ];
        }
        
        let data = await models.customers.paginate(query, { 
            limit, 
            page, 
            sort: { createdAt: -1 },
            populate: { path: 'city', select: 'name state country' }
        });
        return response.success('Customer list fetched!', data, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.getCustomersList = async (req, res) => {
    try {
        let query = { isDeleted: { $ne: true } };
        
        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            query.city = { $in: req.adminCities };
        }
        
        let data = await models.customers.find(query).sort({ name: 1 }).select('name mobile image isActive city').populate('city', 'name');
        return response.success('Customer list fetched!', data, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.deleteCustomer = async (req, res) => {
    try {
        const { _id } = req.body;
        
        let query = { _id };
        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            query.city = { $in: req.adminCities };
        }
        
        // Check if admin has access to this customer
        const customer = await models.customers.findOne(query);
        if (!customer) {
            return response.success('Customer not found or access denied', null, res);
        }
        
        let hasAddress = await models.addresses.countDocuments({ customer: _id, isDeleted: false });
        let hasOrders = await models.orders.countDocuments({ customer: _id, isDeleted: false });
        if (hasAddress == 0 && hasOrders == 0) {
            let result = await models.customers.findByIdAndUpdate(_id, { isDeleted: true }, { new: true });
            if (result) {
                return response.success('Customer deleted successfully!', true, res);
            } else {
                return response.success('Unable to delete customer', null, res);
            }
        } else {
            return response.success('Customer can not be deleted, as there are associated addresses or orders', null, res);
        }
    } catch (err) {
        return response.error(err, res);
    }
}

exports.updateCustomerStatus = async (req, res) => {
    try {
        const { _id, isActive, isVerified } = req.body;
        
        if (!_id) {
            return response.success("Customer ID is required", null, res);
        }

        let query = { _id };
        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            query.city = { $in: req.adminCities };
        }

        // Check if admin has access to this customer
        const customer = await models.customers.findOne(query);
        if (!customer) {
            return response.success('Customer not found or access denied', null, res);
        }

        const updateData = {};
        if (isActive !== undefined) updateData.isActive = isActive;
        if (isVerified !== undefined) updateData.isVerified = isVerified;

        if (Object.keys(updateData).length === 0) {
            return response.success("No status fields provided to update", null, res);
        }

        const updatedCustomer = await models.customers.findByIdAndUpdate(
            _id,
            { $set: updateData },
            { new: true }
        ).populate('city', 'name state country');

        if (!updatedCustomer) {
            return response.success("Customer not found", null, res);
        }

        return response.success("Customer status updated successfully", updatedCustomer, res);
    } catch (err) {
        return response.error(err, res);
    }
}
