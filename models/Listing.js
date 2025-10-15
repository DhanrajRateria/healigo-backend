const mongoose = require('mongoose');

const ListingSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Please provide a title'],
    trim: true
  },
  slug: {
    type: String,
    unique: true
  },
  description: {
    type: String,
    required: [true, 'Please provide a description']
  },
  type: {
    type: String,
    required: [true, 'Please specify the type'],
    enum: ['wellness', 'ayurveda', 'medical']
  },
  medicalCategory: {
    type: String,
    enum: ['general', 'orthopedic', 'cardiac', 'dental', 'cosmetic', 'fertility', 'ophthalmology', 'other'],
    required: function() {
      return this.type === 'medical';
    }
  },
  wellnessCategory: {
    type: String,
    enum: ['yoga', 'meditation', 'massage', 'retreat', 'spa', 'other'],
    required: function() {
      return this.type === 'wellness' || this.type === 'ayurveda';
    }
  },
  location: {
    address: String,
    city: {
      type: String,
      required: [true, 'Please provide a city']
    },
    state: {
      type: String,
      required: [true, 'Please provide a state']
    },
    country: {
      type: String,
      default: 'India'
    },
    coordinates: {
      lat: Number,
      lng: Number
    }
  },
  price: {
    type: Number,
    required: [true, 'Please provide a price']
  },
  discount: {
    type: Number,
    default: 0
  },
  duration: {
    type: Number,
    required: [true, 'Please specify the duration in days']
  },
  images: [
    {
      url: String,
      caption: String
    }
  ],
  amenities: [String],
  featured: {
    type: Boolean,
    default: false
  },
  averageRating: {
    type: Number,
    min: [1, 'Rating must be at least 1'],
    max: [5, 'Rating must not be more than 5'],
    default: 4.5
  },
  reviewCount: {
    type: Number,
    default: 0
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

ListingSchema.index({ type: 1, city: 1, state: 1 });
ListingSchema.index({ price: 1 });
ListingSchema.index({ featured: 1 });

// Virtual for reviews
ListingSchema.virtual('reviews', {
  ref: 'Review',
  localField: '_id',
  foreignField: 'listing',
  justOne: false
});

// Create slug from title
ListingSchema.pre('save', function(next) {
  if (this.isModified('title')) {
    this.slug = this.title
      .toLowerCase()
      .replace(/[^\w ]+/g, '')
      .replace(/ +/g, '-');
  }
  next();
});

module.exports = mongoose.model('Listing', ListingSchema);