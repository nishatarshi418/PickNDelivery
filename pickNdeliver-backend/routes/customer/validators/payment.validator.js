const Joi = require('joi');

const processPaymentValidator = Joi.object({
    orderId: Joi.string().required().messages({
        'string.empty': 'Order ID is required',
        'any.required': 'Order ID is required'
    }),
    paymentMethod: Joi.string().valid('cash', 'online').required().messages({
        'any.only': 'Payment method must be either cash or online',
        'any.required': 'Payment method is required'
    }),
    paymentDetails: Joi.object({}),
    extraDetails: Joi.object({}).optional()
});

const getPaymentDetailsValidator = Joi.object({
    orderId: Joi.string().required().messages({
        'string.empty': 'Order ID is required',
        'any.required': 'Order ID is required'
    }),
    paymentMethod: Joi.string().valid('cash', 'online').optional().messages({
        'any.only': 'Payment method must be either cash or online'
    })
});

const updatePaymentStatusValidator = Joi.object({
    paymentId: Joi.string().required().messages({
        'string.empty': 'Payment ID is required',
        'any.required': 'Payment ID is required'
    }),
    status: Joi.string().valid('pending', 'completed', 'failed', 'refunded', 'cancelled').required().messages({
        'any.only': 'Status must be one of: pending, completed, failed, refunded, cancelled',
        'any.required': 'Status is required'
    }),
    notes: Joi.string().optional()
});

module.exports = {
    processPaymentValidator,
    getPaymentDetailsValidator,
    updatePaymentStatusValidator
};
