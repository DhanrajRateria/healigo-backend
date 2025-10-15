const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const Blog = require('../models/Blog');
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
    folder: 'medical-tourism/blogs',
    allowed_formats: ['jpg', 'jpeg', 'png']
  }
});

// Setup multer
const upload = multer({ storage: storage });

// @route   GET /api/blogs
// @desc    Get all blogs
// @access  Public
router.get('/', async (req, res) => {
  try {
    let query = {};
    
    // Filter by category
    if (req.query.category) {
      query.category = req.query.category;
    }
    
    // Only get published blogs (unless admin requests)
    if (!req.user || req.user.role !== 'admin') {
      query.published = true;
    }
    
    // Filter by search term
    if (req.query.search) {
      const searchRegex = new RegExp(req.query.search, 'i');
      query.$or = [
        { title: searchRegex },
        { content: searchRegex },
        { tags: searchRegex }
      ];
    }
    
    // Pagination
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const startIndex = (page - 1) * limit;
    
    // Sort (newest first by default)
    const sortBy = req.query.sort || '-createdAt';
    
    const blogs = await Blog.find(query)
      .sort(sortBy)
      .skip(startIndex)
      .limit(limit)
      .populate('author', 'name avatar');
    
    // Get total count for pagination
    const total = await Blog.countDocuments(query);
    
    res.json({
      success: true,
      count: blogs.length,
      total,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit)
      },
      data: blogs
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/blogs/:id
// @desc    Get blog by ID
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id)
      .populate('author', 'name avatar');
    
    if (!blog) {
      return res.status(404).json({ message: 'Blog not found' });
    }
    
    // Increment view count
    blog.views += 1;
    await blog.save();
    
    res.json({
      success: true,
      data: blog
    });
  } catch (err) {
    console.error(err.message);
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ message: 'Blog not found' });
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/blogs
// @desc    Create a blog
// @access  Private (Admin only)
router.post('/', [protect, authorize('admin'), upload.single('coverImage')], async (req, res) => {
  try {
    const {
      title,
      content,
      category,
      tags,
      published
    } = req.body;
    
    // Process tags (comma-separated string to array)
    const tagsArray = tags ? tags.split(',').map(tag => tag.trim()) : [];
    
    const blog = new Blog({
      title,
      content,
      author: req.user.id,
      category,
      coverImage: req.file ? req.file.path : 'https://res.cloudinary.com/demo/image/upload/v1/default-blog.jpg',
      tags: tagsArray,
      published: published === 'false' ? false : true
    });
    
    await blog.save();
    
    res.status(201).json({
      success: true,
      data: blog
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/blogs/:id
// @desc    Update blog
// @access  Private (Admin only)
router.put('/:id', [protect, authorize('admin')], async (req, res) => {
  try {
    let blog = await Blog.findById(req.params.id);
    
    if (!blog) {
      return res.status(404).json({ message: 'Blog not found' });
    }
    
    // Process tags if provided
    if (req.body.tags) {
      req.body.tags = req.body.tags.split(',').map(tag => tag.trim());
    }
    
    blog = await Blog.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });
    
    res.json({
      success: true,
      data: blog
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/blogs/:id
// @desc    Delete blog
// @access  Private (Admin only)
router.delete('/:id', [protect, authorize('admin')], async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id);
    
    if (!blog) {
      return res.status(404).json({ message: 'Blog not found' });
    }
    
    await blog.remove();
    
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