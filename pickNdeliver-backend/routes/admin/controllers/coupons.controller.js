const response = require('../../../utils/response');
const models = require('../../../models/z-index');

exports.saveCoupon = async (req, res) => {
    try {
        let { _id, code, description, type, discount, minOrderAmount, expiryDate, isActive, city } = req.body;

        // Handle "all cities" case: if city is empty string, treat as global (city: null)
        const isGlobal = (city === '' || city == null);
        const couponCity = isGlobal ? null : city;

        // If not global, validate that the city exists and is active
        if (!isGlobal) {
            const cityExists = await models.cities.findOne({
                _id: city,
                isDeleted: { $ne: true },
                isActive: true
            });
            if (!cityExists) {
                return response.badRequest(res, "Invalid or inactive city");
            }
        }

        let obj = {
            code,
            description,
            type,
            discount,
            minOrderAmount,
            expiryDate,
            isActive,
            city: couponCity  // null for all cities, ObjectId otherwise
        };

        if (!_id || _id === '') {
            // === CREATE NEW COUPON ===

            // Check for duplicate code
            // If global (city: null), check only among other global coupons
            // If specific city, check only within that city
            const duplicateQuery = { code: code };
            if (isGlobal) {
                duplicateQuery.city = null;
            } else {
                duplicateQuery.city = couponCity;
            }

            const existingCoupon = await models.coupons.findOne(duplicateQuery);
            if (existingCoupon) {
                return response.badRequest(res, 'Coupon with this code already exists for this scope!');
            }

            const result = await models.coupons.create(obj);
            const populatedCoupon = await models.coupons.findById(result._id)
                .populate('city', 'name state country');

            return response.success('Coupon created', populatedCoupon, res);

        } else {
            // === UPDATE EXISTING COUPON ===

            // First, check access (same as before)
            let query = { _id: _id };
            if (req.adminCities && req.adminCities.length > 0) {
                query.city = { $in: req.adminCities };
            } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
                return response.badRequest(res, "Coupon not found or access denied");
            }

            // Also allow superAdmin to edit global coupons
            if (req.adminRole === 'superAdmin') {
                // superAdmin can edit anything
            } else {
                // non-superAdmin can only edit coupons in their cities (not global ones)
                query.city = { $ne: null, $in: req.adminCities };
            }

            const existingCoupon = await models.coupons.findOne(query);
            if (!existingCoupon) {
                return response.badRequest(res, "Coupon not found or access denied");
            }

            // Check code uniqueness on update
            if (code && code !== existingCoupon.code) {
                const codeQuery = { code: code, _id: { $ne: _id } };
                if (isGlobal) {
                    codeQuery.city = null;
                } else {
                    codeQuery.city = couponCity;
                }
                const codeExists = await models.coupons.findOne(codeQuery);
                if (codeExists) {
                    return response.badRequest(res, 'Coupon with this code already exists for this scope!');
                }
            }

            // If changing from city-specific to global or vice versa, superAdmin only?
            // (Optional restriction: only superAdmin can make a coupon global)
            if (req.adminRole !== 'superAdmin' && isGlobal && existingCoupon.city !== null) {
                return response.badRequest(res, "Only superAdmin can create global coupons");
            }

            const result = await models.coupons.findByIdAndUpdate(_id, obj, { new: true })
                .populate('city', 'name state country');

            if (result) {
                return response.success('Coupon information updated!', result, res);
            } else {
                return response.badRequest(res, 'Unable to update information!');
            }
        }
    } catch (err) {
        return response.error(err, res);
    }
};

exports.getCoupons = async (req, res) => {
    try {
        const { search, page, limit } = req.body;
        let query = {};

        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            query.city = { $in: req.adminCities };
        } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
            // If sub-admin has no cities, return no coupons
            return response.success('Coupon list fetched!', { docs: [], totalDocs: 0, limit, page, totalPages: 0, hasNextPage: false, hasPrevPage: false }, res);
        }

        if (search) {
            let searchRegex = new RegExp(search, 'i');
            query.$or = [
                { code: searchRegex },
                { description: searchRegex }
            ];
        }
        let data = await models.coupons.paginate(query, {
            limit,
            page,
            sort: { createdAt: -1 },
            populate: { path: 'city', select: 'name state country' }
        });
        return response.success('Coupon list fetched!', data, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.deleteCoupon = async (req, res) => {
    try {
        const { _id } = req.body;
        let query = { _id: _id };

        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            query.city = { $in: req.adminCities };
        } else if (req.adminRole !== 'superAdmin' && (!req.adminCities || req.adminCities.length === 0)) {
            return response.badRequest(res, "Coupon not found or access denied");
        }

        // Check if coupon exists and admin has access
        const coupon = await models.coupons.findOne(query);
        if (!coupon) {
            return response.badRequest(res, "Coupon not found or access denied");
        }

        await models.coupons.findByIdAndDelete(_id);
        return response.success('Coupon deleted successfully!', true, res);
    } catch (err) {
        return response.error(err, res);
    }
}
