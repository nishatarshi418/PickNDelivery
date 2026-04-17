const response = require("../../../utils/response");
const { encrypt, decrypt } = require("../../../utils/encryptor");
const helpers = require("../../../utils/helpers");
const Admin = require("../../../models/admin.model");

const models = require("../../../models/z-index");

exports.register = async (req, res) => {
  try {
    const { name, emailId, password } = req.body;
    if (await Admin.findOne({ emailId })) {
      return response.badRequest(res, "Admin already exists");
    }

    // Check if any super admin exists
    const superAdminExists = await Admin.findOne({ role: 'superAdmin', isDeleted: { $ne: true } });
    const role = superAdminExists ? 'admin' : 'superAdmin'; // First admin becomes super admin

    let encryptedPassword = encrypt(password);

    const admin = await Admin.create({
      name,
      emailId,
      password: encryptedPassword,
      role
    });
    return response.success("Admin registered successfully", admin, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.login = async (req, res) => {
  try {
    const { emailId, password } = req.body;
    const admin = await models.admins.findOne({ emailId, isActive: true, isDeleted: { $ne: true } });
    if (!admin || decrypt(admin.password) !== password) {
      return response.success("Invalid email or password", null, res);
    }
    const payload = { id: admin._id, type: "admin" };
    let token = helpers.generateToken(payload);
    let configData = await models.config.findOne({}).sort({ createdAt: -1 });
    const data = {
      token: token,
      config: configData,
      admin: { id: admin._id, name: admin.name, emailId: admin.emailId, role: admin.role || 'admin', image: admin.image },
    };

    const authData = await models.authentication.findOne({
      adminId: admin._id,
    });

    if (authData) {
      await models.authentication.updateOne(
        { _id: authData._id },
        { $set: { token } }
      );
    } else {
      await models.authentication.create({
        adminId: admin._id,
        token,
      });
    }

    return response.success("Login successfully!", data, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.getProfile = async (req, res) => {
  try {
    const adminId = req.token.id;
    const admin = await models.admins.findOne({ _id: adminId, isDeleted: { $ne: true } })
      .select("-password")
      .populate("cities", "name state country");
    return response.success(
      admin != null ? "Profile fetched!" : "Invalid Token!",
      admin,
      res
    );
  } catch (err) {
    return response.error(err, res);
  }
};

exports.saveCountryConfig = async (req, res) => {
  try {
    const { code, country, flag, currencySign } = req.body;
    if (!(code && country && flag && currencySign)) {
      return response.badRequest(res, "Please provide all the fields!");
    }

    let exist = await models.config.findOne({ code });
    if (exist) {
      let config = await models.config.findByIdAndUpdate(exist._id, { code, country, flag, currencySign }, { new: true });
      return response.success('Config saved successfully!', config, res);
    } else {
      let config = await models.config.create({ code, country, flag, currencySign });
      return response.success('Config saved successfully!', config, res);
    }

  } catch (err) {
    return response.error(err, res);
  }
}

exports.deleteCountryConfig = async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) { return response.badRequest(res, "Please provide all the fields!"); }
    await models.config.findOneAndDelete({ code }, { new: true });
    return response.success('Config deleted successfully!', true, res);
  } catch (err) {
    return response.error(err, res);
  }
};


exports.getCountryConfig = async (req, res) => {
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
    const adminId = req.token.id;
    const admin = await models.admins.findById(adminId);
    if (!admin) {
      return response.success("Admin not found!", null, res);
    }

    let updateData = {};
    
    if (req.body.name) {
      updateData.name = req.body.name;
    }
    
    if (req.body.emailId) {
      updateData.emailId = req.body.emailId;
    }

    // Handle image upload if provided
    if (req.file != null) {
      updateData.image = req.file.path.split('\\').join('/'); // Convert backslashes to forward slashes
    }

    const updatedAdmin = await models.admins.findByIdAndUpdate(
      adminId,
      { $set: updateData },
      { new: true, runValidators: true }
    ).select("-password");

    if (updatedAdmin) {
      return response.success("Profile updated successfully", updatedAdmin, res);
    } else {
      return response.success("Unable to update profile", null, res);
    }
  } catch (err) {
    return response.error(err, res);
  }
};

exports.changePassword = async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    const adminId = req.token.id;
    const admin = await models.admins.findById(adminId);
    if (!admin) {
      return response.success("Admin not found!", null, res);
    }
    if (decrypt(admin.password) !== oldPassword) {
      return response.success("Invalid old password!", null, res);
    }
    let encryptedPassword = encrypt(newPassword);
    await models.admins.findByIdAndUpdate(
      adminId,
      { password: encryptedPassword },
      { new: true }
    );
    return response.success("Password changed successfully!", true, res);
  } catch (err) {
    return response.error(err, res);
  }
};
