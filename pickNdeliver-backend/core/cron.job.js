const mongoose = require('mongoose');
const cron = require('node-cron');
const models = require('../models/z-index');

  cron.schedule('0 0 * * *', async () => {
    try {
      await models.riders.updateMany(
        { isDuty: true },
        { $set: { isDuty: false } }
      );

      // 2. Calculate and update average review for each rider
      const riders = await models.riders.find({ isDeleted: false }).select('_id');
      
      for (const rider of riders) {
        // Get all reviews for this rider
        const reviews = await models.Review.find({ riderId: rider._id }).select('review');
        
        if (reviews.length > 0) {
          // Calculate average review
          const totalReviews = reviews.length;
          const sumReviews = reviews.reduce((sum, review) => sum + review.review, 0);
          const averageReview = Number((sumReviews / totalReviews).toFixed(2));

          // Update rider's review field
          await models.riders.updateOne(
            { _id: rider._id },
            { $set: { review: averageReview } }
          );
        }
      }
    } catch (error) {
      console.error('Error in rider duty and review update cron job:', error);
    }
  }, {
    scheduled: true,
    timezone: 'Asia/Kolkata'
  });
