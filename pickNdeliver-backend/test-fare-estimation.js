// Test script for Fare Estimation API
// This script demonstrates how to use the new fare estimation API

const axios = require('axios');

const API_BASE_URL = 'http://localhost:3000/api/customer';

// Test data for fare estimation
const testData = {
  vehicleType: "64a1b2c3d4e5f6789012345a", // Replace with actual vehicle type ID
  pickupLocation: {
    coordinates: ["28.6139", "77.2090"] // Delhi coordinates
  },
  dropLocation: [
    {
      coordinates: ["28.6140", "77.2091"], // Nearby Delhi coordinates
      productDetails: [
        {
          name: "Electronics Package",
          weight: 2.5,
          isVulnerable: true,
          category: "64a1b2c3d4e5f6789012345b" // Replace with actual category ID
        }
      ]
    }
  ],
  couponCode: "SAVE20" // Optional coupon code
};

// Test without coupon
const testDataWithoutCoupon = {
  vehicleType: "64a1b2c3d4e5f6789012345a",
  pickupLocation: {
    coordinates: ["28.6139", "77.2090"]
  },
  dropLocation: [
    {
      coordinates: ["28.6140", "77.2091"],
      productDetails: [
        {
          name: "Regular Package",
          weight: 1.0,
          isVulnerable: false
        }
      ]
    }
  ]
};

async function testFareEstimation() {
  try {
    console.log('🚀 Testing Fare Estimation API...\n');

    // Test 1: Basic fare estimation without coupon
    console.log('Test 1: Basic fare estimation (no coupon)');
    console.log('Request:', JSON.stringify(testDataWithoutCoupon, null, 2));
    
    const response1 = await axios.post(`${API_BASE_URL}/get-fare-estimation`, testDataWithoutCoupon);
    console.log('Response:', JSON.stringify(response1.data, null, 2));
    console.log('✅ Test 1 passed\n');

    // Test 2: Fare estimation with coupon
    console.log('Test 2: Fare estimation with coupon');
    console.log('Request:', JSON.stringify(testData, null, 2));
    
    const response2 = await axios.post(`${API_BASE_URL}/get-fare-estimation`, testData);
    console.log('Response:', JSON.stringify(response2.data, null, 2));
    console.log('✅ Test 2 passed\n');

    // Test 3: Invalid vehicle type
    console.log('Test 3: Invalid vehicle type');
    const invalidData = {
      ...testDataWithoutCoupon,
      vehicleType: "invalid-id"
    };
    
    try {
      const response3 = await axios.post(`${API_BASE_URL}/get-fare-estimation`, invalidData);
      console.log('❌ Test 3 failed - should have returned error');
    } catch (error) {
      console.log('Expected error:', error.response?.data || error.message);
      console.log('✅ Test 3 passed - correctly handled invalid vehicle type\n');
    }

    // Test 4: Missing required fields
    console.log('Test 4: Missing required fields');
    const incompleteData = {
      vehicleType: "64a1b2c3d4e5f6789012345a"
      // Missing pickupLocation and dropLocation
    };
    
    try {
      const response4 = await axios.post(`${API_BASE_URL}/get-fare-estimation`, incompleteData);
      console.log('❌ Test 4 failed - should have returned validation error');
    } catch (error) {
      console.log('Expected validation error:', error.response?.data || error.message);
      console.log('✅ Test 4 passed - correctly handled missing fields\n');
    }

    console.log('🎉 All tests completed!');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    if (error.response) {
      console.error('Response data:', error.response.data);
      console.error('Response status:', error.response.status);
    }
  }
}

// Run the tests
if (require.main === module) {
  testFareEstimation();
}

module.exports = { testFareEstimation };
