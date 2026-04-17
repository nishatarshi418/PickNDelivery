const response = require("../../../utils/response");
const { encrypt, decrypt } = require("../../../utils/encryptor");
const models = require("../../../models/z-index");

// Get all admins with pagination
exports.getAdmins = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "", role = "", isActive = "" } = req.body;
    const currentAdmin = await models.admins.findById(req.token.id);

    if (!currentAdmin) {
      return response.unAuthorized(res, "Admin not found");
    }

    // Only superAdmin can view admin list
    if (currentAdmin.role !== 'superAdmin') {
      return response.unAuthorized(res, "You don't have permission to view admins");
    }

    const query = { isDeleted: { $ne: true } };

    // Search by name or email
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { emailId: { $regex: search, $options: "i" } },
      ];
    }

    // Filter by role
    if (role) {
      query.role = role;
    }

    // Filter by status
    if (isActive !== "") {
      query.isActive = isActive === "true" || isActive === true;
    }

    // Exclude self from the list
    query._id = { $ne: currentAdmin._id };

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { createdAt: -1 },
      select: "-password",
      populate: [
        { path: "createdBy", select: "name emailId role" },
        { path: "cities", select: "name state country" }
      ],
    };

    const admins = await models.admins.paginate(query, options);

    return response.success("Admins fetched successfully", admins, res);
  } catch (err) {
    console.error("Error fetching admins:", err);
    return response.error(err, res);
  }
};

// Get single admin by ID
exports.getAdminById = async (req, res) => {
  try {
    const { adminId } = req.body;
    const currentAdmin = await models.admins.findById(req.token.id);

    if (!currentAdmin) {
      return response.unAuthorized(res, "Admin not found");
    }

    if (currentAdmin.role !== 'superAdmin') {
      return response.unAuthorized(res, "You don't have permission to view admin details");
    }

    const admin = await models.admins
      .findOne({ _id: adminId, isDeleted: { $ne: true } })
      .select("-password")
      .populate("createdBy", "name emailId role")
      .populate("cities", "name state country");

    if (!admin) {
      return response.badRequest(res, "Admin not found");
    }

    return response.success("Admin fetched successfully", admin, res);
  } catch (err) {
    console.error("Error fetching admin:", err);
    return response.error(err, res);
  }
};

// Create new admin
exports.createAdmin = async (req, res) => {
  try {
    const { name, emailId, password, role = "admin", cities } = req.body;
    const currentAdmin = await models.admins.findById(req.token.id);

    if (!currentAdmin) {
      return response.unAuthorized(res, "Admin not found");
    }

    // Only superAdmin can create admins
    if (currentAdmin.role !== 'superAdmin') {
      return response.unAuthorized(res, "You don't have permission to create admins");
    }

    // Validate role - only 'admin' and 'superAdmin' are allowed
    if (!['admin', 'superAdmin'].includes(role)) {
      return response.badRequest(res, "Invalid role. Allowed roles: admin, superAdmin");
    }

    // Validate required fields
    if (!name || !emailId || !password) {
      return response.badRequest(res, "Name, email and password are required");
    }

    // Check if email already exists
    const existingAdmin = await models.admins.findOne({ emailId, isDeleted: { $ne: true } });
    if (existingAdmin) {
      return response.badRequest(res, "Admin with this email already exists");
    }

    // Parse and validate cities if provided
    let cityIds = [];
    if (cities) {
      // Handle both string (comma-separated) and array formats
      cityIds = typeof cities === 'string' ? cities.split(',').filter(id => id.trim()) : cities;
      
      if (cityIds.length > 0) {
        const validCities = await models.cities.find({ 
          _id: { $in: cityIds }, 
          isDeleted: { $ne: true }, 
          isActive: true 
        });
        if (validCities.length !== cityIds.length) {
          return response.badRequest(res, "One or more invalid or inactive cities selected");
        }
      }
    }

    const encryptedPassword = encrypt(password);

    const adminData = {
      name,
      emailId,
      password: encryptedPassword,
      role,
      cities: cityIds,
      createdBy: currentAdmin._id,
      isActive: true,
    };

    // Handle image upload
    if (req.file) {
      adminData.image = req.file.path.split("\\").join("/");
    }

    const newAdmin = await models.admins.create(adminData);

    const adminResponse = await models.admins
      .findById(newAdmin._id)
      .select("-password")
      .populate("createdBy", "name emailId role")
      .populate("cities", "name state country");

    return response.success("Admin created successfully", adminResponse, res);
  } catch (err) {
    console.error("Error creating admin:", err);
    return response.error(err, res);
  }
};

// Update admin
exports.updateAdmin = async (req, res) => {
  try {
    const { _id, name, emailId, password, role, isActive, cities } = req.body;
    const currentAdmin = await models.admins.findById(req.token.id);

    if (!currentAdmin) {
      return response.unAuthorized(res, "Admin not found");
    }

    if (currentAdmin.role !== 'superAdmin') {
      return response.unAuthorized(res, "You don't have permission to update admins");
    }

    const adminToUpdate = await models.admins.findOne({ _id, isDeleted: { $ne: true } });
    if (!adminToUpdate) {
      return response.badRequest(res, "Admin not found");
    }

    // Cannot update self
    if (currentAdmin._id.toString() === adminToUpdate._id.toString()) {
      return response.badRequest(res, "Cannot update your own account from here. Use profile settings.");
    }

    const updateData = {};

    if (name) updateData.name = name;
    if (emailId) {
      // Check if email is being changed and if it already exists
      if (emailId !== adminToUpdate.emailId) {
        const existingAdmin = await models.admins.findOne({ 
          emailId, 
          isDeleted: { $ne: true }, 
          _id: { $ne: _id } 
        });
        if (existingAdmin) {
          return response.badRequest(res, "Admin with this email already exists");
        }
      }
      updateData.emailId = emailId;
    }
    if (password) {
      updateData.password = encrypt(password);
    }
    if (role && ['admin', 'superAdmin'].includes(role)) {
      updateData.role = role;
    }
    if (typeof isActive === 'boolean') {
      updateData.isActive = isActive;
    }
    
    // Handle cities update (can be empty array to remove all cities)
    if (cities !== undefined) {
      // Handle both string (comma-separated) and array formats
      let cityIds = typeof cities === 'string' ? cities.split(',').filter(id => id.trim()) : cities;
      
      if (cityIds.length > 0) {
        const validCities = await models.cities.find({ 
          _id: { $in: cityIds }, 
          isDeleted: { $ne: true }, 
          isActive: true 
        });
        if (validCities.length !== cityIds.length) {
          return response.badRequest(res, "One or more invalid or inactive cities selected");
        }
      }
      updateData.cities = cityIds;
    }

    // Handle image upload
    if (req.file) {
      updateData.image = req.file.path.split("\\").join("/");
    }

    const updatedAdmin = await models.admins
      .findByIdAndUpdate(_id, { $set: updateData }, { new: true })
      .select("-password")
      .populate("createdBy", "name emailId role")
      .populate("cities", "name state country");

    return response.success("Admin updated successfully", updatedAdmin, res);
  } catch (err) {
    console.error("Error updating admin:", err);
    return response.error(err, res);
  }
};

// Delete admin (soft delete)
exports.deleteAdmin = async (req, res) => {
  try {
    const { adminId } = req.body;
    const currentAdmin = await models.admins.findById(req.token.id);

    if (!currentAdmin) {
      return response.unAuthorized(res, "Admin not found");
    }

    if (currentAdmin.role !== 'superAdmin') {
      return response.unAuthorized(res, "You don't have permission to delete admins");
    }

    const adminToDelete = await models.admins.findOne({ _id: adminId, isDeleted: { $ne: true } });
    if (!adminToDelete) {
      return response.badRequest(res, "Admin not found");
    }

    // Cannot delete self
    if (currentAdmin._id.toString() === adminId) {
      return response.badRequest(res, "Cannot delete your own account");
    }

    await models.admins.findByIdAndUpdate(adminId, { $set: { isDeleted: true, isActive: false } });

    return response.success("Admin deleted successfully", true, res);
  } catch (err) {
    console.error("Error deleting admin:", err);
    return response.error(err, res);
  }
};

// Update admin status
exports.updateAdminStatus = async (req, res) => {
  try {
    const { adminId, isActive } = req.body;
    const currentAdmin = await models.admins.findById(req.token.id);

    if (!currentAdmin) {
      return response.unAuthorized(res, "Admin not found");
    }

    if (currentAdmin.role !== 'superAdmin') {
      return response.unAuthorized(res, "You don't have permission to update admin status");
    }

    const adminToUpdate = await models.admins.findOne({ _id: adminId, isDeleted: { $ne: true } });
    if (!adminToUpdate) {
      return response.badRequest(res, "Admin not found");
    }

    // Cannot deactivate self
    if (currentAdmin._id.toString() === adminId && isActive === false) {
      return response.badRequest(res, "Cannot deactivate your own account");
    }

    const updatedAdmin = await models.admins
      .findByIdAndUpdate(adminId, { $set: { isActive } }, { new: true })
      .select("-password");

    return response.success("Admin status updated successfully", updatedAdmin, res);
  } catch (err) {
    console.error("Error updating admin status:", err);
    return response.error(err, res);
  }
};

