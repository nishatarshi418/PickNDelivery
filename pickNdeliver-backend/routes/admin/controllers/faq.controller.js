const response = require('../../../utils/response');
const models = require('../../../models/z-index');

exports.createFaq = async (req, res) => {
    try {
        const { question, answer } = req.body;
        if (!question || !answer) {
            return response.success('Question and answer are required', null, res);
        }
        
        const faq = await models.faqs.create({ question, answer });
        return response.success('FAQ created', faq, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.getFaqs = async (req, res) => {
    try {
        let { page = 1, limit = 10, search = '' } = req.body;
        const options = {
            page: parseInt(page),
            limit: parseInt(limit),
            sort: { _id: -1 }
        };
        const query = search ? { question: { $regex: search, $options: 'i' } } : {};
        const result = await models.faqs.paginate(query, options);
        return response.success('FAQs list', result, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.getAllFaqs = async (req, res) => {
    try {
        const result = await models.faqs.find({});
        return response.success('FAQs list', result, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.getFaq = async (req, res) => {
    try {
        const { id } = req.body;
        const faq = await models.faqs.findOne({ _id: id });
        if (!faq) return response.success('FAQ not found', null, res);
        return response.success('FAQ details', faq, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.updateFaq = async (req, res) => {
    try {
        const { _id, question, answer } = req.body;
        if (!question || !answer) {
            return response.success('Question and answer are required', null, res);
        }
        const faq = await models.faqs.findOneAndUpdate(
            { _id: _id },
            { question, answer },
            { new: true }
        );
        if (!faq) return response.success('FAQ not found', null, res);
        return response.success('FAQ updated', faq, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.deleteFaq = async (req, res) => {
    try {
        const { id } = req.body;
        const faq = await models.faqs.findOneAndDelete({ _id: id });
        if (!faq) return response.success('FAQ not found', null, res);
        return response.success('FAQ deleted', null, res);
    } catch (err) {
        return response.error(err, res);
    }
};