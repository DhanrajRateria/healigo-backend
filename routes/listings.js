const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const Listing = require('../models/Listing');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// Configure storage
const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'medical-tourism/listings',
    allowed_formats: ['jpg', 'jpeg', 'png']
  }
});

// Setup multer
const upload = multer({ storage: storage });

// @route   GET /api/listings
// @desc    Get all listings with filtering
// @access  Public
router.get('/', async (req, res) => {
  try {
    let query = {};
    
    // Filter by type
    if (req.query.type) {
      query.type = req.query.type;
    }
    
    // Filter by category
    if (req.query.medicalCategory) {
      query.medicalCategory = req.query.medicalCategory;
    }
    
    if (req.query.wellnessCategory) {
      query.wellnessCategory = req.query.wellnessCategory;
    }
    
    // Filter by location
    if (req.query.city) {
      query['location.city'] = new RegExp(req.query.city, 'i');
    }
    
    if (req.query.state) {
      query['location.state'] = new RegExp(req.query.state, 'i');
    }
    
    // Filter by price range
    if (req.query.minPrice && req.query.maxPrice) {
      query.price = { 
        $gte: parseInt(req.query.minPrice), 
        $lte: parseInt(req.query.maxPrice) 
      };
    } else if (req.query.minPrice) {
      query.price = { $gte: parseInt(req.query.minPrice) };
    } else if (req.query.maxPrice) {
      query.price = { $lte: parseInt(req.query.maxPrice) };
    }
    
    // Filter by search term
    if (req.query.search) {
      const searchRegex = new RegExp(req.query.search, 'i');
      query.$or = [
        { title: searchRegex },
        { description: searchRegex },
        { 'location.city': searchRegex },
        { 'location.state': searchRegex }
      ];
    }
    
    // For featured listings
    if (req.query.featured === 'true') {
      query.featured = true;
    }
    
    // Pagination
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const startIndex = (page - 1) * limit;
    
    // Sort
    let sortOption = {};
    if (req.query.sort) {
      const sortBy = req.query.sort;
      if (sortBy === 'price-low') {
        sortOption = { price: 1 };
      } else if (sortBy === 'price-high') {
        sortOption = { price: -1 };
      } else if (sortBy === 'rating') {
        sortOption = { averageRating: -1 };
      } else if (sortBy === 'newest') {
        sortOption = { createdAt: -1 };
      }
    } else {
      // Default sort
      sortOption = { createdAt: -1 };
    }
    
    const listings = await Listing.find(query)
      .sort(sortOption)
      .skip(startIndex)
      .limit(limit)
      .populate('reviews');
    
    // Get total count for pagination
    const total = await Listing.countDocuments(query);
    
    res.json({
      success: true,
      count: listings.length,
      total,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit)
      },
      data: listings
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/listings/:id
// @desc    Get listing by ID
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const listing = await Listing.findById(req.params.id).populate('reviews');
    
    if (!listing) {
      return res.status(404).json({ message: 'Listing not found' });
    }
    
    res.json({
      success: true,
      data: listing
    });
  } catch (err) {
    console.error(err.message);
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ message: 'Listing not found' });
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/listings
// @desc    Create a listing
// @access  Private (Admin only)
router.post('/', [protect, authorize('admin'), upload.array('images', 10)], async (req, res) => {
  try {
    const {
      title,
      description,
      type,
      medicalCategory,
      wellnessCategory,
      address,
      city,
      state,
      lat,
      lng,
      price,
      discount,
      duration,
      amenities
    } = req.body;
    
    // Process uploaded images
    const images = req.files ? req.files.map((file, index) => ({
      url: file.path,
      caption: `Image ${index + 1} for ${title}`
    })) : [];
    
    // Process amenities (comma-separated string to array)
    const amenitiesArray = amenities ? amenities.split(',').map(item => item.trim()) : [];
    
    const listing = new Listing({
      title,
      description,
      type,
      ...(type === 'medical' && { medicalCategory }),
      ...((type === 'wellness' || type === 'ayurveda') && { wellnessCategory }),
      location: {
        address,
        city,
        state,
        country: 'India',
        coordinates: {
          lat: parseFloat(lat) || 0,
          lng: parseFloat(lng) || 0
        }
      },
      price: parseFloat(price),
      discount: parseFloat(discount) || 0,
      duration: parseInt(duration),
      images,
      amenities: amenitiesArray
    });
    
    await listing.save();
    
    res.status(201).json({
      success: true,
      data: listing
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/listings/:id
// @desc    Update listing
// @access  Private (Admin only)
router.put('/:id', [protect, authorize('admin')], async (req, res) => {
  try {
    let listing = await Listing.findById(req.params.id);
    
    if (!listing) {
      return res.status(404).json({ message: 'Listing not found' });
    }
    
    listing = await Listing.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });
    
    res.json({
      success: true,
      data: listing
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/listings/:id
// @desc    Delete listing
// @access  Private (Admin only)
router.delete('/:id', [protect, authorize('admin')], async (req, res) => {
  try {
    const listing = await Listing.findById(req.params.id);
    
    if (!listing) {
      return res.status(404).json({ message: 'Listing not found' });
    }
    
    await listing.remove();
    
    res.json({
      success: true,
      data: {}
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;