const mongoose = require('mongoose');

const ReviewSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  listing: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Listing',
    required: true
  },
  rating: {
    type: Number,
    min: 1,
    max: 5,
    required: [true, 'Please provide a rating']
  },
  title: {
    type: String,
    required: [true, 'Please provide a title'],
    trim: true
  },
  comment: {
    type: String,
    required: [true, 'Please provide a comment']
  },
  images: [String],
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Prevent user from submitting more than one review per listing
ReviewSchema.index({ listing: 1, user: 1 }, { unique: true });

// Static method to get avg rating
ReviewSchema.statics.getAverageRating = async function(listingId) {
  const obj = await this.aggregate([
    {
      $match: { listing: listingId }
    },
    {
      $group: {
        _id: '$listing',
        averageRating: { $avg: '$rating' },
        reviewCount: { $sum: 1 }
      }
    }
  ]);

  try {
    if (obj[0]) {
      await this.model('Listing').findByIdAndUpdate(listingId, {
        averageRating: obj[0].averageRating.toFixed(1),
        reviewCount: obj[0].reviewCount
      });
    } else {
      await this.model('Listing').findByIdAndUpdate(listingId, {
        averageRating: 4.5,
        reviewCount: 0
      });
    }
  } catch (err) {
    console.error(err);
  }
};

// Call getAverageRating after save
ReviewSchema.post('save', function() {
  this.constructor.getAverageRating(this.listing);
});

// Call getAverageRating after remove
ReviewSchema.post('remove', function() {
  this.constructor.getAverageRating(this.listing);
});

module.exports = mongoose.model('Review', ReviewSchema);