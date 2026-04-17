const response = require("../../../utils/response");
const helpers = require("../../../utils/helpers");
const models = require("../../../models/z-index");
const otpService = require('../../../utils/otpServices');
const moment = require('moment');
const { BY_PASS_NUMBERS } = require('../../../core/constants');

const generateOtp = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

exports.register = async (req, res) => {
  try {
    const { name, emailId, mobile, profileId, city } = req.body;

    if(!name && !emailId && !mobile && !city)
    if (await models.customers.findOne({ emailId })) {
      return response.badRequest(
        res,
        "customer already registered with this emailId"
      );
    }


    if (city) {
      const cityExists = await models.cities.findOne({ 
        _id: city, 
        isDeleted: { $ne: true }, 
        isActive: true 
      });
      if (!cityExists) {
        return response.badRequest(res, "Invalid or inactive city");
      }
    }

    const customer = await models.customers.create({
      name,
      mobile,
      emailId,
      profileId,
      city: city || null,
    });

    // Populate city details
    await customer.populate('city', 'name state country');

    return response.success("Customer registered successfully", customer, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.updateCustomerProfile = async (req, res) => {
  try {
    const { name, mobile, emailId, extraDetails, city } = req.body;

    let customerId = req.token.id;
    // Check if customer exists
    const customer = await models.customers.findOne({ _id: req.token.id, isDeleted: false });
    if (!customer) {
      return response.badRequest(res, "Customer not found or has been deleted");
    }

    // Check for email uniqueness if emailId is being updated
    if (emailId && emailId !== customer.emailId) {
      const existingCustomer = await models.customers.findOne({ emailId, isDeleted: false });
      if (existingCustomer) {
        return response.badRequest(res, "Email already in use by another customer");
      }
    }

    // Validate city if provided
    if (city !== undefined) {
      if (city && city !== 'null' && city !== 'undefined') {
        const cityExists = await models.cities.findOne({ 
          _id: city, 
          isDeleted: { $ne: true }, 
          isActive: true 
        });
        if (!cityExists) {
          return response.badRequest(res, "Invalid or inactive city");
        }
      }
    }

    // Prepare update object with provided fields or existing data as defaults
    const updateData = {
      name: name !== undefined ? name : customer.name,
      mobile: mobile !== undefined ? mobile : customer.mobile,
      emailId: emailId !== undefined ? emailId : customer.emailId,
      extraDetails: extraDetails !== undefined ? extraDetails : customer.extraDetails,
    };

    // Handle city update
    if (city !== undefined) {
      updateData.city = (city && city !== 'null' && city !== 'undefined') ? city : null;
    } else {
      updateData.city = customer.city;
    }

    // Handle image upload if provided, using the same logic as saveCustomer
    if (req.file != null) {
      updateData.image = req.file.path.split('\\').join('/'); // Convert backslashes to forward slashes
    } else {
      updateData.image = customer.image; // Use existing image if not provided
    }

    // Update customer profile
    const updatedCustomer = await models.customers.findByIdAndUpdate(
      customerId,
      { $set: updateData },
      { new: true, runValidators: true }
    ).populate('city', 'name state country');

    if (updatedCustomer) {
      return response.success("Customer profile updated successfully", updatedCustomer, res);
    } else {
      return response.success("Unable to update customer information", null, res);
    }
  } catch (err) {
    return response.error(err, res);
  }
};

exports.login = async (req, res) => {
  try {
    const { mobile, emailId, googleId, appleId, machineId, fcmToken, loginType, name, image } = req.body;

    // Validate required fields based on login type
    if (!loginType || !machineId) {
      return response.success("Please provide login type and machine ID!", null, res);
    }

    if (loginType === 'mobile' && !mobile) {
      return response.success("Please provide mobile number for mobile login!", null, res);
    }

    if (loginType === 'google' && (!googleId || !emailId)) {
      return response.success("Please provide Google ID and email for Google login!", null, res);
    }

    if (loginType === 'apple' && (!appleId || !emailId)) {
      return response.success("Please provide Apple ID and email for Apple login!", null, res);
    }

    let user = null;
    let isDifferentDevice = false;

    // Find user based on login type
    if (loginType === 'mobile') {
      user = await models.customers.findOne({ mobile, isDeleted: false });
    } else if (loginType === 'google') {
      user = await models.customers.findOne({
        $or: [
          { googleId: googleId },
          { emailId: emailId }
        ],
        isDeleted: false
      });
    } else if (loginType === 'apple') {
      user = await models.customers.findOne({
        $or: [
          { appleId: appleId },
          { emailId: emailId }
        ],
        isDeleted: false
      });
    }

    if (!user) {
      // Create new user
      let newUserData = {
        machineId,
        fcmToken,
        loginType,
        isActive: true,
        isVerified: true
      };

      if (loginType === 'mobile') {
        newUserData.mobile = mobile;
      } else if (loginType === 'google') {
        newUserData.googleId = googleId;
        newUserData.emailId = emailId;
        newUserData.name = name || '';
      } else if (loginType === 'apple') {
        newUserData.appleId = appleId;
        newUserData.emailId = emailId;
        newUserData.name = name || '';
      }

      let newUser = await models.customers.create(newUserData);
      let payload = {
        id: newUser._id,
        mobile: newUser.mobile,
        emailId: newUser.emailId
      };
      let token = helpers.generateToken(payload);

      const data = {
        token: token,
        isVerified: true,
        user: newUser
      };
      return response.success("LoggedIn Successfully!", data, res);
    } else {
      // Existing user
      if (!user.isActive) {
        return response.badRequest(res, "Account is deactivated by admin!");
      }

      // Update user data if needed
      let updateData = {
        machineId,
        fcmToken,
        isVerified: true
      };

      // Update social login IDs if not already set
      if (loginType === 'google' && !user.googleId) {
        updateData.googleId = googleId;
      }
      if (loginType === 'apple' && !user.appleId) {
        updateData.appleId = appleId;
      }

      // Update name and image if provided and not already set
      if (name && !user.name) {
        updateData.name = name;
      }
      if (image && !user.image) {
        updateData.image = image;
      }

      await models.customers.findByIdAndUpdate(user._id, { $set: updateData });

      let payload = {
        id: user._id,
        mobile: user.mobile,
        emailId: user.emailId
      };
      let token = helpers.generateToken(payload);

      // Check if it's a different device
      if (!user.machineId || user.machineId === '') {
        isDifferentDevice = false;
      } else if (user.machineId === machineId) {
        isDifferentDevice = true;
      } else {
        isDifferentDevice = false;
      }

      // isVerified: !isDifferentDevice,
      let config = await models.config.findOne().select("-_id -__v").lean();
      const data = {
        token: token,
        isVerified: true,
        config: config,
        user: user
      };
      return response.success("LoggedIn Successfully!", data, res);
    }
  } catch (err) {
    return response.error(err, res);
  }
}

exports.getProfile = async (req, res) => {
  try {
    const customerId = req.token.id;
    const customer = await models.customers.findById(customerId)
      .select("-password")
      .populate('city', 'name state country'); 
    return response.success(
      customer != null ? "Profile fetched!" : "Invalid Token!",
      customer,
      res
    );
  } catch (err) {
    return response.error(err, res);
  }
};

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


const otpServiceInstance = new otpService();

exports.sendOtp = async (req, res) => {
  try {
    let { mobile, countryCode, name } = req.body;
    if (!mobile) {
      return response.success("please provide mobile no", 0, res);
    }
    
    // Check if customer exists (optional - allows new registration)
    let user = await models.customers.findOne({ mobile, isDeleted: false });
    
    // Handle country code removal for OTP service
    let mobileForOtp = mobile;
    if (countryCode && !BY_PASS_NUMBERS.includes(mobile)) {
      mobileForOtp = String(mobile).replace(countryCode, '');
    }

    if (!BY_PASS_NUMBERS.includes(mobile)) {
      // Send OTP (works for both existing and new customers for registration)
      const customerName = user?.name || name || 'user';
      const otpResult = await otpServiceInstance.sendOTP(mobileForOtp, customerName);
      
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

    // Find or create customer
    let user = await models.customers.findOne({ mobile, isDeleted: false });

    if (!user) {
      // Create new customer if doesn't exist (auto-registration via OTP)
      const newUserData = {
        mobile: mobile,
        name: name || '',
        machineId: machineId || '',
        fcmToken: fcmToken || '',
        isActive: true,
        isVerified: true,
        loginType: 'mobile'
      };
      user = await models.customers.create(newUserData);
    } else {
      // Existing customer - check if active
      if (!user.isActive) {
        return response.success("Account is deactivated by admin!", 0, res);
      }

      // Update user data
      const updateData = {
        isVerified: true
      };

      if (machineId) {
        updateData.machineId = machineId;
      }
      if (fcmToken) {
        updateData.fcmToken = fcmToken;
      }
      if (name && !user.name) {
        updateData.name = name;
      }

      await models.customers.findByIdAndUpdate(user._id, { $set: updateData });
      // Refresh user data
      user = await models.customers.findById(user._id);
    }

    // Generate JWT token
    let payload = {
      id: user._id,
      mobile: user.mobile,
      emailId: user.emailId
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
