
const response = require('../../../utils/response');
const models = require('../../../models/z-index');

exports.saveMessageTemplate = async (req, res) => {
    try {
        let { _id, name, message, isActive } = req.body;
        let obj = { name, message, isActive };

        if (_id == null || _id == '') {
            let existingCustomer = await models.messageTemplates.findOne({ name: name });
            if (existingCustomer) {
                return response.success('Message template with this name already exists!',null, res);
            } else {
                let result = await models.messageTemplates.create(obj);
                return response.success('Message template created!', result, res);
            }
        } else {
            let result = await models.messageTemplates.findByIdAndUpdate(_id, obj, { new: true });
            if (result) {
                return response.success('Message template updated!', result, res);
            } else {
                return response.success('Unable to update message template!', null, res);
            }
        }
    } catch (err) {
        return response.error(err, res);
    }
};

exports.getMessageTemplates = async (req, res) => {
    try {
        const { search, page, limit } = req.body;
        let searchRegex = new RegExp(search, 'i');
        let data = await models.messageTemplates.paginate({
            $or: [
                { name: { $regex: searchRegex } },
                { message: { $regex: searchRegex } }
            ],
        }, { limit, page, sort: { createdAt: -1 } });
        return response.success('Message templates fetched!', data, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.deleteMessageTemplate = async (req, res) => {
    try {
        const { _id } = req.body;
        await models.messageTemplates.findByIdAndDelete(_id);
        return response.success('Message template deleted successfully!', true, res);
    } catch (err) {
        return response.error(err, res);
    }
}
