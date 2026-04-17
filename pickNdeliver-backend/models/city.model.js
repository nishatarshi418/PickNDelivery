const mongoose = require('mongoose');
const mongoosePaginate = require('mongoose-paginate-v2');

const citySchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    state: {
        type: String,
        default: ""
    },
    country: {
        type: String,
        default: ""
    },
    isActive: {
        type: Boolean,
        default: true
    },
    isDeleted: {
        type: Boolean,
        default: false
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'admins',
        default: null
    }
}, { timestamps: true });

citySchema.plugin(mongoosePaginate);

module.exports = mongoose.model('cities', citySchema);

