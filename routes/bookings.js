const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const Booking = require('../models/Booking');
const Listing = require('../models/Listing');
const nodemailer = require('nodemailer');

// Configure nodemailer
const transporter = nodemailer.createTransport({
  service: process.env.EMAIL_SERVICE,
  auth: {
    user: process.env.EMAIL_USERNAME,
    pass: process.env.EMAIL_PASSWORD
  }
});

// @route   GET /api/bookings
// @desc    Get user bookings
// @access  Private
router.get('/', protect, async (req, res) => {
  try {
    const bookings = await Booking.find({ user: req.user.id })
      .populate('listing', 'title images location price type')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: bookings.length,
      data: bookings
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/bookings/:id
// @desc    Get booking by ID
// @access  Private
router.get('/:id', protect, async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate('listing', 'title images location price type description')
      .populate('user', 'name email');

    // Check if booking exists
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    // Check if booking belongs to user or user is admin
    if (booking.user._id.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ message: 'Not authorized to access this booking' });
    }

    res.json({
      success: true,
      data: booking
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/bookings
// @desc    Create booking
// @access  Private
router.post('/', protect, async (req, res) => {
  try {
    const {
      listingId,
      startDate,
      endDate,
      guestDetails,
      specialRequests
    } = req.body;

    // Check if listing exists
    const listing = await Listing.findById(listingId);
    
    if (!listing) {
      return res.status(404).json({ message: 'Listing not found' });
    }

    // Calculate total price based on duration and listing price
    const start = new Date(startDate);
    const end = new Date(endDate);
    const durationInDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
    
    let totalPrice = listing.price;
    
    // Apply discount if any
    if (listing.discount > 0) {
      totalPrice = totalPrice * (1 - listing.discount / 100);
    }

    // Create booking
    const booking = new Booking({
      user: req.user.id,
      listing: listingId,
      startDate,
      endDate,
      guestDetails,
      totalPrice,
      specialRequests
    });

    await booking.save();

    // Send confirmation email
    const emailContent = `
      <h1>Booking Confirmation</h1>
      <p>Thank you for booking with us!</p>
      <h2>${listing.title}</h2>
      <p><strong>Dates:</strong> ${new Date(startDate).toLocaleDateString()} to ${new Date(endDate).toLocaleDateString()}</p>
      <p><strong>Guest:</strong> ${guestDetails.name}</p>
      <p><strong>Total Price:</strong> ₹${totalPrice.toFixed(2)}</p>
      <p>We will contact you shortly with further details.</p>
    `;

    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: guestDetails.email,
      subject: 'Booking Confirmation - Medical Tourism India',
      html: emailContent
    });

    res.status(201).json({
      success: true,
      data: booking
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/bookings/:id
// @desc    Update booking status
// @access  Private (Admin only)
router.put('/:id', protect, async (req, res) => {
  try {
    const { status, paymentStatus } = req.body;

    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(401).json({ message: 'Not authorized to update bookings' });
    }

    let booking = await Booking.findById(req.params.id);
    
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { status, paymentStatus },
      { new: true, runValidators: true }
    ).populate('listing', 'title')
     .populate('user', 'name email');

    // Send status update email
    const emailContent = `
      <h1>Booking Status Update</h1>
      <p>Your booking for "${booking.listing.title}" has been updated:</p>
      <p><strong>Status:</strong> ${status}</p>
      <p><strong>Payment Status:</strong> ${paymentStatus}</p>
      <p>If you have any questions, please contact our support team.</p>
    `;

    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: booking.user.email,
      subject: `Booking Update - ${status}`,
      html: emailContent
    });

    res.json({
      success: true,
      data: booking
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/bookings/:id
// @desc    Cancel booking
// @access  Private
router.delete('/:id', protect, async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }
    
    // Check if booking belongs to user or user is admin
    if (booking.user.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ message: 'Not authorized to cancel this booking' });
    }

    // Update status to cancelled instead of deleting
    booking.status = 'cancelled';
    await booking.save();
    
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