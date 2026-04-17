const response = require("../../../utils/response");
const { encrypt, decrypt } = require("../../../utils/encryptor");
const helpers = require("../../../utils/helpers");
const models = require("../../../models/z-index");
const otpService = require('../../../utils/otpServices');
const moment = require('moment');
const { sendMessageToUser } = require("../../../core/socket");
const { BY_PASS_NUMBERS } = require('./../../../core/constants');

// Instantiate otpService
const otpServiceInstance = new otpService();
const generateOtp = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};


exports.register = async (req, res) => {
    try {
        let object = req.body;
        let existingRider = await models.riders.findOne({ mobile: object.mobile });
        if (existingRider) {
            return response.success("Rider already exists!", null, res);
        } else {
            if (req.files) {
                const fileFields = [
                    'image', 'rcBookImage', 'aadharCardFrontImage', 'aadharCardBackImage',
                    'licenceImage', 'panCardImage', 'rcBackImage', 'vehicleImage'
                ];

                fileFields.forEach(field => {
                    if (req.files[field] && req.files[field][0]) {
                        object[field] = req.files[field][0].path.split('\\').join('/');
                    }
                });
            }

            object.extraDetails = JSON.parse(object.extraDetails);
            let newRider = new models.riders(object);
            await newRider.save();
            return response.success("Rider saved successfully", true, res);
        }

    } catch (err) {
        return response.error(err, res);
    }
}

exports.loginApp = async (req, res) => {
    try {
        const { mobile, machineId, fcmToken } = req.body;

        // Validate required fields
        if (!mobile || !machineId) {
            return response.success("please provide mobile No", 0, res);
        }

        const user = await models.riders.findOne({ mobile, isActive: true, isVerified: true });

        if (!user) {
            return response.success("rider not found or contact to administration", 0, res);
        }

        let isDifferentDevice = false;
        if (!user.machineId || user.machineId === '') {
            isDifferentDevice = false;
        } else if (user.machineId === machineId) {
            isDifferentDevice = true;
        } else {
            isDifferentDevice = false;
        }

        user.fcmToken = fcmToken;
        await user.save();
        const userResponse = user.toObject();
        delete userResponse.password;
        delete userResponse.otp;
        delete userResponse.otpExpires;
        userResponse.isDifferentDevice = isDifferentDevice;
        let payload = {
            id: user._id,
            mobile: user.mobile,
            name: user.name,
        };

        let token = helpers.generateToken(payload);
        const data = {
            token: token,
            rider: userResponse,
        };

        if (!isDifferentDevice) {
            return response.success("different device login", 0, res);
        }
        return response.success("login successful", data, res);
    } catch (err) {
        return response.error(err, res);
    }
}



exports.sendOtp = async (req, res) => {
    try {
        let { mobile, countryCode, name } = req.body;
        if (!mobile) {
            return response.success("please provide mobile no", 0, res);
        }
        
        // Check if rider exists and is verified
        const user = await models.riders.findOne({ mobile, isDeleted: { $ne: true } });
        if (!user) {
            return response.success("rider not exists!", 0, res);
        }
        
        if (!user.isVerified) {
            return response.success("rider not verified. Please contact administration!", 0, res);
        }
        
        if (!user.isActive) {
            return response.success("rider account is deactivated. Please contact administration!", 0, res);
        }

        // Handle country code removal for OTP service
        let mobileForOtp = mobile;
        if (countryCode && !BY_PASS_NUMBERS.includes(mobile)) {
            mobileForOtp = String(mobile).replace(countryCode, '');
        }

        if (!BY_PASS_NUMBERS.includes(mobile)) {
            const otpResult = await otpServiceInstance.sendOTP(mobileForOtp, name || user.name || 'rider');
            if (!otpResult.success) {
                return response.success("failed to send otp", 0, res);
            }
            // Return sessionId if available
            const responseData = otpResult.data?.sessionId 
                ? { sessionId: otpResult.data.sessionId } 
                : { success: true };
            return response.success("otp sent successfully", responseData, res);
        } else {
            // Bypass mode for test numbers
            return response.success("otp sent successfully", { sessionId: "a1234567890" }, res);
        }
    } catch (err) {
        return response.error(err, res);
    }
};

exports.verifyOtp = async (req, res) => {
    try {
        let { mobile, countryCode, otp, machineId, fcmToken, name } = req.body;
        if (!mobile || !otp) {
            return response.success("please provide mobile and otp", 0, res);
        }

        // Find rider
        const user = await models.riders.findOne({ mobile, isDeleted: { $ne: true } });
        if (!user) {
            return response.success("rider not found or contact to administration", 0, res);
        }

        // Check if rider is verified
        if (!user.isVerified) {
            return response.success("rider not verified. Please contact administration!", 0, res);
        }

        // Handle country code removal for OTP verification
        let mobileForOtp = mobile;
        if (countryCode && !BY_PASS_NUMBERS.includes(mobile)) {
            mobileForOtp = String(mobile).replace(countryCode, '');
        }

        // Verify OTP
        if (!BY_PASS_NUMBERS.includes(mobileForOtp)) {
            const otpResult = await otpServiceInstance.verifyOTP(mobileForOtp, otp);
            if (!otpResult.success) {
                return response.success(otpResult.message || "invalid otp or expires", 0, res);
            }
        } else {
            // Bypass mode for test numbers
            if (String(otp) != String(process.env.BY_PASS_OTP)) {
                return response.success("invalid otp or expires", 0, res);
            }
        }

        // Check if rider is active
        if (!user.isActive) {
            return response.success("rider account is deactivated. Please contact administration!", 0, res);
        }

        // Update rider device information
        const updateData = {};
        if (machineId) {
            updateData.machineId = machineId;
        }
        if (fcmToken) {
            updateData.fcmToken = fcmToken;
        }
        
        if (Object.keys(updateData).length > 0) {
            await models.riders.findByIdAndUpdate(user._id, { $set: updateData });
            // Refresh user data
            const updatedUser = await models.riders.findById(user._id);
            Object.assign(user, updatedUser.toObject());
        }

        // Generate JWT token
        let payload = {
            id: user._id,
            mobile: user.mobile,
            name: user.name,
        };

        let token = helpers.generateToken(payload);
        
        // Prepare user response
        const userResponse = user.toObject();
        delete userResponse.password;
        delete userResponse.otp;
        delete userResponse.otpExpires;

        // Get config if available
        let config = await models.config.findOne().select("-_id -__v").lean();

        const data = {
            token: token,
            isVerified: true,
            user: userResponse
        };

        // Add config if available
        if (config) {
            data.config = config;
        }

        return response.success("otp verified successfully", data, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.getVehicleDetails = async (req, res) => {
    try {
        const vechileData = await models.vehicleTypes.find({}).select('name maximumWeightCapacity');
        if (vechileData.length == 0) {
            return response.success("no data found", [], res);
        }
        return response.success("data fetched successfully", vechileData, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.getConfig = async (req, res) => {
    try {
        let config = await models.config.find({}).sort({ createdAt: -1 });
        if (config.length == 0) {
            config = await models.config.create({
                code: '+91',
                country: 'India',
                flag: '🇮🇳',
                currencySign: '₹'
            });
            config = [config];
        }
        return response.success('Config fetched successfully!', config, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const riderId = req.user?.id;

        let object = req.body;
        let existingRider = await models.riders.findOne({ _id: riderId });
        if (!existingRider) {
            return response.success("ridernot found!", 0, res);
        }

        if (req.files) {
            const fileFields = [
                'image', 'rcBookImage', 'aadharCardFrontImage', 'aadharCardBackImage',
                'licenceImage', 'panCardImage', 'rcBackImage', 'vehicleImage'
            ];

            fileFields.forEach(field => {
                if (req.files[field] && req.files[field][0]) {
                    object[field] = req.files[field][0].path.split('\\').join('/');
                }
            });
        }

        if (object?.extraDetails) {
            object.extraDetails = JSON.parse(object.extraDetails);
        }

        const updatedRider = await models.riders.findOneAndUpdate(
            { _id: riderId },
            { $set: object },
            { new: true, runValidators: true }
        );

        if (!updatedRider) {
            return response.error("Failed to update rider profile", res);
        }

        // Remove sensitive fields from response
        const riderResponse = updatedRider.toObject();
        delete riderResponse.otp;
        delete riderResponse.otpExpires;

        return response.success("Profile updated successfully", riderResponse, res);
    } catch (err) {
        return response.error(err.message || "Failed to update profile", res);
    }
};

exports.getProfile = async (req, res) => {
    try {
        const riderId = req.user?.id;
        if (!riderId) {
            return response.error("Rider ID is required", res);
        }

        const rider = await models.riders.findOne({ _id: riderId, isDeleted: false });
        if (!rider) {
            return response.success("Rider not found", 0, res);
        }

        // Remove sensitive fields from response
        const riderResponse = rider.toObject();
        delete riderResponse.otp;
        delete riderResponse.otpExpires;

        return response.success("Profile retrieved successfully", riderResponse, res);
    } catch (err) {
        return response.error(err.message || "Failed to retrieve profile", res);
    }
};

exports.updateLocation = async (req, res) => {
    const { latitude, longitude } = req.body;
    try {
        if (latitude == null || longitude == null) {
            return response.success("please provide latitude and longitude", 0, res);
        }
        const riderId = req.user?.id;
        await models.riders.findByIdAndUpdate(riderId, {
            coordinates: [latitude.toString(), longitude.toString()]
        }, { new: true });
        return response.success("Location updated successfully", true, res);
    } catch (err) {
        return response.error(err.message || "Failed to update location", res);
    }
}

exports.newOrderAlert = async (req, res) => {
    try {
        const riderId = req.user?.id;
        if (!riderId) {
            return response.error("Rider ID is required", res);
        }
        let order = await models.orders.find({}).populate({
            path: 'customer',
            model: models.customers,
            select: 'name mobile email coordinates'
        }).sort({ createdAt: -1 }).limit(1);
        sendMessageToUser({
            userId: String(riderId),
            userType: 'rider',
            type: 'assign_order',
            message: {
                userId: riderId,
                type: 'assign_order',
                data: {
                    "order": order[0],
                },
                content: ``
            }
        });
        return response.success("New order alert fetched successfully", order, res);
    } catch (err) {
        return response.error(err.message || "Failed to process new order alert", res);
    }
}

exports.toogleDuty = async (req, res) => {
    try {
        const { dutyStatus } = req.body;
        if (dutyStatus == null || dutyStatus == undefined) {
            return response.success("please select duty status", 0, res);
        }
        let user = await models.riders.findOne({ _id: req.user.id })
        if (!user) {
            return response.success("rider not found", 0, res);
        }
        if (dutyStatus == 'on') {
            user.isDuty = true;
        } else {
            user.isDuty = false;
        }

        await user.save();

        return response.success("status updated successfully", 1, res);
    } catch (err) {
        return response.error(err, res);
    }
};

