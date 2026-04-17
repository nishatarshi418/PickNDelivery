const Joi = require('joi');

const placeOrderValidator = Joi.object({
    vehicleType: Joi.string().required().messages({
        'string.empty': 'Vehicle type is required',
        'any.required': 'Vehicle type is required'
    }),
    pickupLocation: Joi.object({
        block: Joi.string().required().messages({
            'string.empty': 'Pickup block is required',
            'any.required': 'Pickup block is required'
        }),
        address: Joi.string().required().messages({
            'string.empty': 'Pickup address is required',
            'any.required': 'Pickup address is required'
        }),
        coordinates: Joi.array().items(Joi.string()).min(2).max(2).required().messages({
            'array.min': 'Pickup coordinates must have exactly 2 values (latitude and longitude)',
            'array.max': 'Pickup coordinates must have exactly 2 values (latitude and longitude)',
            'any.required': 'Pickup coordinates are required'
        }),
        person: Joi.object({
            name: Joi.string().required().messages({
                'string.empty': 'Pickup person name is required',
                'any.required': 'Pickup person name is required'
            }),
            mobile: Joi.string().required().messages({
                'string.pattern.base': 'Pickup person mobile must be valid',
                'any.required': 'Pickup person mobile is required'
            })
        }).unknown(true)
    }).unknown(true),
    dropLocation: Joi.array().items(
        Joi.object({
            block: Joi.string().required().messages({
                'string.empty': 'Drop block is required',
                'any.required': 'Drop block is required'
            }),
            address: Joi.string().required().messages({
                'string.empty': 'Drop address is required',
                'any.required': 'Drop address is required'
            }),
            coordinates: Joi.array().items(Joi.string()).min(2).max(2).required().messages({
                'array.min': 'Drop coordinates must have exactly 2 values (latitude and longitude)',
                'array.max': 'Drop coordinates must have exactly 2 values (latitude and longitude)',
                'any.required': 'Drop coordinates are required'
            }),
            person: Joi.object({
                name: Joi.string().required().messages({
                    'string.empty': 'Drop person name is required',
                    'any.required': 'Drop person name is required'
                }),
                mobile: Joi.string().required().messages({
                    'string.pattern.base': 'Drop person mobile must be 10 digits',
                    'any.required': 'Drop person mobile is required'
                })
            }).required(),
            productDetails: Joi.array().items(
                Joi.object({
                    name: Joi.string().default('Item').messages({
                        'string.empty': 'Product name is required',
                        'any.required': 'Product name is required'
                    }),
                    weight: Joi.number().min(0).default(0).messages({
                        'number.min': 'Product weight must be non-negative'
                    }),
                    isVulnerable: Joi.boolean().default(false),
                    category: Joi.string().allow(null).default(null)
                })
            ).min(1).required().messages({
                'array.min': 'At least one product detail is required',
                'any.required': 'Product details are required'
            })
        }).unknown(true)
    ).min(1).required().messages({
        'array.min': 'At least one drop location is required',
        'any.required': 'Drop locations are required'
    }),
    paymentMethod: Joi.string().valid('cash', 'online').default('cash').messages({
        'any.only': 'Payment method must be either cash or online'
    }),
    couponCode: Joi.string().optional().allow('', null).messages({
        'string.base': 'Coupon code must be a string'
    }),
    extraDetails: Joi.object().allow(null).default(null)
}).unknown(true);

const cancelOrderValidator = Joi.object({
    orderId: Joi.string().required().messages({
        'string.empty': 'Order ID is required',
        'any.required': 'Order ID is required'
    })
});

const getOrderByIdValidator = Joi.object({
    orderId: Joi.string().required().messages({
        'string.empty': 'Order ID is required',
        'any.required': 'Order ID is required'
    })
});

const getCustomerOrdersValidator = Joi.object({
    page: Joi.number().integer().min(1).default(1).messages({
        'number.base': 'Page must be a number',
        'number.integer': 'Page must be an integer',
        'number.min': 'Page must be at least 1'
    }),
    limit: Joi.number().integer().min(1).max(100).default(10).messages({
        'number.base': 'Limit must be a number',
        'number.integer': 'Limit must be an integer',
        'number.min': 'Limit must be at least 1',
        'number.max': 'Limit cannot exceed 100'
    }),
    status: Joi.string().valid('created','pending','assigned','reassigned', 'running','delivered','returned','cancelled').optional().messages({
        'any.only': 'Status must be one of: created, pending, assigned, reassigned, running, delivered, returned, cancelled'
    }),
    date: Joi.date().iso().optional().messages({
        'date.base': 'Date must be a valid date',
        'date.format': 'Date must be in ISO format (YYYY-MM-DD)'
    }),
    filterType: Joi.string().valid('today', 'past', 'specific-date', 'all').optional().messages({
        'any.only': 'Filter type must be one of: today, past, specific-date, all'
    })
});

const fareEstimationValidator = Joi.object({
    vehicleType: Joi.string().required().messages({
        'string.empty': 'Vehicle type is required',
        'any.required': 'Vehicle type is required'
    }),
    pickupLocation: Joi.object({
        coordinates: Joi.array().items(Joi.string()).min(2).max(2).required().messages({
            'array.min': 'Pickup coordinates must have exactly 2 values (latitude and longitude)',
            'array.max': 'Pickup coordinates must have exactly 2 values (latitude and longitude)',
            'any.required': 'Pickup coordinates are required'
        }),
        address: Joi.string().required().messages({
            'string.empty': 'Pickup address is required',
            'any.required': 'Pickup address is required'
        })
    }).unknown(true),
    dropLocation: Joi.array().items(
        Joi.object({
            coordinates: Joi.array().items(Joi.string()).min(2).max(2).required().messages({
                'array.min': 'Drop coordinates must have exactly 2 values (latitude and longitude)',
                'array.max': 'Drop coordinates must have exactly 2 values (latitude and longitude)',
                'any.required': 'Drop coordinates are required'
            }),
            address: Joi.string().required().messages({
                'string.empty': 'Drop address is required',
                'any.required': 'Drop address is required'
            }),
            productDetails: Joi.array().items(
                Joi.object({
                    weight: Joi.number().min(0).default(0).messages({
                        'number.min': 'Product weight must be non-negative'
                    }),
                    isVulnerable: Joi.boolean().default(false),
                    category: Joi.string().allow(null).default(null)
                }).unknown(true),
            ).min(1).required().messages({
                'array.min': 'At least one product detail is required',
                'any.required': 'Product details are required'
            })
        }).unknown(true)
    ).min(1).required().messages({
        'array.min': 'At least one drop location is required',
        'any.required': 'Drop locations are required'
    }),
    couponCode: Joi.string().optional().allow('', null).messages({
        'string.base': 'Coupon code must be a string'
    })
}).unknown(true);

module.exports = {
    placeOrderValidator,
    cancelOrderValidator,
    getOrderByIdValidator,
    getCustomerOrdersValidator,
    fareEstimationValidator
};
