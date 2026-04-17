const response = require("../../../utils/response");
const models = require("../../../models/z-index");
const Joi = require("joi");

// Helper function to calculate distance between two coordinates using Haversine formula
const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const toRad = (value) => (value * Math.PI) / 180;
  const R = 6371; // Radius of the Earth in kilometers
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c; // Distance in kilometers
  return distance;
};


exports.createOrUpdateAddress = async (req, res) => {
  try {
    // Get customer ID from authenticated token
    const customerId = req.token?.id;
    if (!customerId) {
      return response.badRequest(res, "Customer authentication required");
    }

    const { addressId, label, block, address, landmark, coordinates, isDefault } = req.body;

    // Validate customer existence
    const customerExists = await models.customers.findOne({ _id: customerId, isDeleted: false });
    if (!customerExists) {
      return response.badRequest(res, "Customer not found or has been deleted");
    }

    if (addressId) {
      // Update existing address
      const existingAddress = await models.addresses.findOne({ _id: addressId, isDeleted: false });
      if (!existingAddress) {
        return response.badRequest(res, "Address not found or has been deleted");
      }

      // Ensure customer can only update their own addresses
      if (existingAddress.customer.toString() !== customerId.toString()) {
        return response.badRequest(res, "You can only update your own addresses");
      }

      // Prepare update object with only provided fields
      const updateData = {};
      if (label !== undefined) updateData.label = label;
      if (block !== undefined) updateData.block = block;
      if (address !== undefined) updateData.address = address;
      if (landmark !== undefined) updateData.landmark = landmark;
      if (coordinates !== undefined) updateData.coordinates = coordinates;
      if (isDefault !== undefined) updateData.isDefault = isDefault;

      // If setting this as default, unset other default addresses for this customer
      if (isDefault === true) {
        await models.addresses.updateMany(
          { customer: customerId, _id: { $ne: addressId }, isDeleted: false },
          { $set: { isDefault: false } }
        );
      }

      const updatedAddress = await models.addresses.findByIdAndUpdate(
        addressId,
        { $set: updateData },
        { new: true, runValidators: true }
      ).populate("customer");

      return response.success("Address updated successfully", updatedAddress, res);
    } else {
      // Create new address
      // If this is set as default, unset other default addresses for this customer
      if (isDefault === true) {
        await models.addresses.updateMany(
          { customer: customerId, isDeleted: false },
          { $set: { isDefault: false } }
        );
      }

      const newAddress = await models.addresses.create({
        customer: customerId,
        label: label || "Home",
        block: block || "",
        address: address || "",
        landmark: landmark || "",
        coordinates: coordinates || [],
        isDefault: isDefault || false,
      });

      // Populate customer details for the response
      await newAddress.populate("customer");

      return response.success("Address created successfully", newAddress, res);
    }
  } catch (err) {
    return response.error(err, res);
  }
};

exports.getAddresses = async (req, res) => {
  try {
    // Get customer ID from authenticated token
    const customerId = req.token?.id;
    if (!customerId) {
      return response.badRequest(res, "Customer authentication required");
    }

    const { search } = req.body;

    // Validate customer existence
    const customerExists = await models.customers.findOne({ _id: customerId, isDeleted: false });
    if (!customerExists) {
      return response.badRequest(res, "Customer not found or has been deleted");
    }

    // Build query - only get addresses for authenticated customer
    const query = { customer: customerId, isDeleted: false };

    // Add search functionality if search term is provided
    if (search) {
      query.$or = [
        { label: { $regex: search, $options: "i" } },
        { block: { $regex: search, $options: "i" } },
        { address: { $regex: search, $options: "i" } },
        { landmark: { $regex: search, $options: "i" } },
      ];
    }

    // Fetch addresses, sorted by isDefault (default first), then by createdAt (descending)
    const addresses = await models.addresses
      .find(query)
      .sort({ isDefault: -1, createdAt: -1 }) // Default addresses first, then by creation date
      .populate("customer", "name mobile emailId")
      .lean();

    return response.success("Addresses retrieved successfully", addresses, res);
  } catch (err) {
    return response.error(err, res);
  }
};


exports.getAddressById = async (req, res) => {
  try {
    // Get customer ID from authenticated token
    const customerId = req.token?.id;
    if (!customerId) {
      return response.badRequest(res, "Customer authentication required");
    }

    const { addressId } = req.body;

    // Validate addressId
    // if (!addressId) {
    //   return response.badRequest(res, "Address ID is required");
    // }

    // Find address and ensure it belongs to the customer
    const address = await models.addresses.findOne({ 
      // _id: addressId, 
      customer: customerId,
      isDeleted: false 
    }).populate("customer", "name mobile emailId").lean();

    if (!address) {
      return response.badRequest(res, "Address not found or access denied");
    }

    return response.success("Address retrieved successfully", address, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.deleteAddress = async (req, res) => {
  try {
    // Get customer ID from authenticated token
    const customerId = req.token?.id;
    if (!customerId) {
      return response.badRequest(res, "Customer authentication required");
    }

    const { addressId } = req.body;

    // Validate addressId
    if (!addressId) {
      return response.badRequest(res, "Address ID is required");
    }

    // Check if address exists and belongs to the customer
    const address = await models.addresses.findOne({ _id: addressId, isDeleted: false });
    if (!address) {
      return response.badRequest(res, "Address not found or has been deleted");
    }

    // Ensure customer can only delete their own addresses
    if (address.customer.toString() !== customerId.toString()) {
      return response.badRequest(res, "You can only delete your own addresses");
    }

    // Soft delete address (set isDeleted to true)
    await models.addresses.findByIdAndUpdate(addressId, { $set: { isDeleted: true } });

    return response.success("Address deleted successfully", null, res);
  } catch (err) {
    return response.error(err, res);
  }
};

/**
 * Get nearby addresses based on provided coordinates
 * Finds all saved addresses for the customer and returns those within the specified radius
 */
exports.getNearbyAddresses = async (req, res) => {
  try {
    // Get customer ID from authenticated token
    const customerId = req.token?.id;
    if (!customerId) {
      return response.badRequest(res, "Customer authentication required");
    }

    const { coordinates, radius = 5 } = req.body; // radius in kilometers, default 5km

    // Validate coordinates
    if (!coordinates || !Array.isArray(coordinates) || coordinates.length < 2) {
      return response.badRequest(res, "Valid coordinates array [latitude, longitude] is required");
    }

    const [userLat, userLon] = coordinates;
    const userLatNum = parseFloat(userLat);
    const userLonNum = parseFloat(userLon);

    // Validate coordinate values
    if (isNaN(userLatNum) || isNaN(userLonNum)) {
      return response.badRequest(res, "Invalid coordinate values. Must be valid numbers");
    }

    if (userLatNum < -90 || userLatNum > 90 || userLonNum < -180 || userLonNum > 180) {
      return response.badRequest(res, "Invalid coordinate range. Latitude must be between -90 and 90, Longitude between -180 and 180");
    }

    // Validate customer existence
    const customerExists = await models.customers.findOne({ _id: customerId, isDeleted: false });
    if (!customerExists) {
      return response.badRequest(res, "Customer not found or has been deleted");
    }

    // Get all saved addresses for the customer
    const savedAddresses = await models.addresses
      .find({ customer: customerId, isDeleted: false })
      .populate("customer", "name mobile emailId")
      .lean();

    // Calculate distance for each address and filter by radius
    const nearbyAddresses = savedAddresses
      .map((address) => {
        // Check if address has valid coordinates
        if (!address.coordinates || !Array.isArray(address.coordinates) || address.coordinates.length < 2) {
          return null;
        }

        const [addrLat, addrLon] = address.coordinates;
        const addrLatNum = parseFloat(addrLat);
        const addrLonNum = parseFloat(addrLon);

        // Skip if coordinates are invalid
        if (isNaN(addrLatNum) || isNaN(addrLonNum)) {
          return null;
        }

        // Calculate distance
        const distance = calculateDistance(userLatNum, userLonNum, addrLatNum, addrLonNum);

        // Return address with distance if within radius
        if (distance <= parseFloat(radius)) {
          return {
            ...address,
            distance: Math.round(distance * 100) / 100, // Round to 2 decimal places
          };
        }

        return null;
      })
      .filter((addr) => addr !== null) // Remove null entries
      .sort((a, b) => a.distance - b.distance); // Sort by distance (nearest first)

    return response.success(
      `Found ${nearbyAddresses.length} nearby address(es) within ${radius}km`,
      nearbyAddresses,
      res
    );
  } catch (err) {
    return response.error(err, res);
  }
};

/**
 * Set an address as default
 * Unsets other default addresses for the customer
 */
exports.setDefaultAddress = async (req, res) => {
  try {
    // Get customer ID from authenticated token
    const customerId = req.token?.id;
    if (!customerId) {
      return response.badRequest(res, "Customer authentication required");
    }

    const { addressId } = req.body;

    // Validate addressId
    if (!addressId) {
      return response.badRequest(res, "Address ID is required");
    }

    // Validate customer existence
    const customerExists = await models.customers.findOne({ _id: customerId, isDeleted: false });
    if (!customerExists) {
      return response.badRequest(res, "Customer not found or has been deleted");
    }

    // Find address and ensure it belongs to the customer
    const address = await models.addresses.findOne({
      _id: addressId,
      customer: customerId,
      isDeleted: false,
    });

    if (!address) {
      return response.badRequest(res, "Address not found, deleted, or access denied");
    }

    // Unset other default addresses for this customer
    await models.addresses.updateMany(
      { customer: customerId, _id: { $ne: addressId }, isDeleted: false },
      { $set: { isDefault: false } }
    );

    // Set this address as default
    const updatedAddress = await models.addresses.findByIdAndUpdate(
      addressId,
      { $set: { isDefault: true } },
      { new: true, runValidators: true }
    ).populate("customer", "name mobile emailId");

    return response.success("Address set as default successfully", updatedAddress, res);
  } catch (err) {
    return response.error(err, res);
  }
};