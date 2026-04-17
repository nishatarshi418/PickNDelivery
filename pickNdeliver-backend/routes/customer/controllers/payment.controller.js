const response = require("../../../utils/response");
const models = require("../../../models/z-index");
const {
  processPaymentValidator,
  getPaymentDetailsValidator,
  updatePaymentStatusValidator,
} = require("../validators/payment.validator");

// Process Payment API
exports.processPayment = async (req, res) => {
  try {
   

    const customerId = req.token.id; // Get customer ID from token
    const { orderId, paymentMethod, paymentDetails, extraDetails } = req.body;

    // Verify order exists and belongs to customer
    const order = await models.orders.findOne({
      _id: orderId,
      customer: customerId,
      isDeleted: false,
    }).populate('rider', '_id');

    if (!order) {
      return response.NoFoundDetailsRequest("Order not found", res);
    }


    // Check if payment already exists for this order
    const existingPayment = await models.paymentDetails.findOne({
      customer: customerId,
      orderId: orderId,
    });

    if (existingPayment) {
      // Update existing payment details instead of creating new one
      const updatedPayment = await models.paymentDetails.findByIdAndUpdate(
        existingPayment._id,
        {
          paymentMethod,
          paymentDetails: {
            ...paymentDetails,
            orderId,
            processedAt: new Date(),
            status: paymentMethod === 'cash' ? 'pending' : 'pending'
          },
          extraDetails: extraDetails || {},
          rider: order.rider ? order.rider._id : existingPayment.rider
        },
        { new: true }
      ).populate("customer", "name mobile emailId");

      return response.success("Payment details updated successfully", updatedPayment, res);
    }


    // Create payment record
    const paymentData = {
      customer: customerId,
      orderId: orderId,
      paymentMethod,
      paymentDetails: paymentDetails,
      extraDetails: extraDetails || {},
      rider: order.rider ? order.rider._id : undefined
    };

    const payment = await models.paymentDetails.create(paymentData);

    // Update order with payment information
    await models.orders.findByIdAndUpdate(orderId, {
      paymentId: payment._id,
      paymentMethod,
    });


    // Populate payment with customer details
    const populatedPayment = await models.paymentDetails
      .findById(payment._id)
      .populate("customer", "name mobile emailId");

    return response.success("Payment processed successfully", populatedPayment, res);
  } catch (err) {
    console.error('Error in processPayment:', err);
    return response.error(err.message || "Failed to process payment", res);
  }
};

exports.getPaymentDetails = async (req, res) => {
  try {
    // Validate request body
    const { error, value } = getPaymentDetailsValidator.validate(req.body);
    if (error) {
      return response.validationErrorWithMessage(error.details[0].message, res);
    }

    const customerId = req.token.id;
    const { orderId, paymentMethod } = value;

    // Build query for finding payment details
    let query = {
      customer: customerId,
      orderId: orderId,
    };

    // Add payment method filter if provided
    if (paymentMethod) {
      query.paymentMethod = paymentMethod;
    }

    // Find payment details for the order
    const payment = await models.paymentDetails
      .findOne(query)
      .populate("customer", "name mobile emailId")
      .populate("rider", "name mobile");

    if (!payment) {
      return response.NoFoundDetailsRequest("Payment details not found", res);
    }

    return response.success("Payment details fetched successfully", payment, res);
  } catch (err) {
    console.error('Error in getPaymentDetails:', err);
    return response.error(err.message || "Failed to fetch payment details", res);
  }
};


exports.getPaymentHistory = async (req, res) => {
  try {
    const customerId = req.token.id;
    const { page = 1, limit = 10, status, paymentMethod } = req.body || {};

    let query = {
      customer: customerId,
    };

    // Add filters if provided
    if (status) {
      query.status = status;
    }
    if (paymentMethod) {
      query.paymentMethod = paymentMethod;
    }

    const payments = await models.paymentDetails.paginate(query, {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { createdAt: -1 },
      populate: [
        {
          path: "customer",
          model: models.customers,
          select: "name mobile emailId",
        },
        {
          path: "rider",
          model: models.riders,
          select: "name mobile",
        },
      ],
    });

    return response.success("Payment history fetched successfully", payments, res);
  } catch (err) {
    console.error('Error in getPaymentHistory:', err);
    return response.error(err.message || "Failed to fetch payment history", res);
  }
};

