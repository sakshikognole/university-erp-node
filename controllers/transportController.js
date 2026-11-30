const BusRoute = require('../models/BusRoute');
const Driver   = require('../models/Driver');
const Vehicle  = require('../models/Vehicle');
const BusPass  = require('../models/BusPass');
const Student  = require('../models/Student');
const { createNotification } = require('../utils/notificationHelper');
const Notification = require('../models/Notification');

// ── Shared backend validation (mirrors transportValidation.js on the frontend) ──

const ROUTE_NAME_RE = /^[\p{L}\p{N}\s\-,()/:]+$/u;
const DRIVER_NAME_RE = /^[\p{L}\s\-'.]+$/u;
const HAS_LETTER = /\p{L}/u;
const HAS_ALNUM  = /[\p{L}\p{N}]/u;
const CONTACT_RE = /^\+91 \d{10}$/;
const LICENSE_RE = /^[A-Z]{2}[-/ ]?\d{2}[-/ ]?\d{4}[-/ ]?\d{7}$/i;
const VEHICLE_ID_RE = /^[\p{L}\p{N}\-]+$/u;
const VEHICLE_NAME_RE = /^[\p{L}\p{N}\s\-.]+$/u;
const REG_RE  = /^[A-Z]{2}[- ]?\d{1,2}[- ]?[A-Z]{1,3}[- ]?\d{1,4}$/i;
const PASS_ID_RE = /^BP-\d{4}$/i;

const validateRouteName = (v) => {
  const t = (v || '').trim();
  if (!t) return 'Route Name is required.';
  if (!HAS_ALNUM.test(t)) return 'Route Name must contain at least one letter or digit.';
  if (!ROUTE_NAME_RE.test(t)) return 'Route Name contains unsupported characters.';
  return null;
};

const validateDriverName = (v) => {
  const t = (v || '').trim();
  if (!t) return 'Enter a valid driver name.';
  if (!HAS_LETTER.test(t)) return 'Enter a valid driver name.';
  if (!DRIVER_NAME_RE.test(t)) return 'Enter a valid driver name.';
  return null;
};

const validateContact = (v) => {
  const t = (v || '').trim();
  if (!t) return null;
  if (!CONTACT_RE.test(t)) return 'Enter a valid contact number in the format +91 XXXXXXXXXX.';
  return null;
};

const validateLicense = (v) => {
  const t = (v || '').trim().toUpperCase();
  if (!t) return 'License number is required.';
  if (!LICENSE_RE.test(t)) return 'Enter a valid driving license number.';
  return null;
};

const validateVehicleId = (v) => {
  const t = (v || '').trim();
  if (!t) return 'Vehicle ID is required.';
  if (!VEHICLE_ID_RE.test(t)) return 'Vehicle ID must contain only letters, numbers, and hyphens.';
  return null;
};

const validateVehicleName = (v) => {
  const t = (v || '').trim();
  if (!t) return 'Enter a valid vehicle name or model.';
  if (!HAS_ALNUM.test(t)) return 'Enter a valid vehicle name or model.';
  if (!VEHICLE_NAME_RE.test(t)) return 'Enter a valid vehicle name or model.';
  return null;
};

const validateRegistration = (v) => {
  const t = (v || '').trim().toUpperCase();
  if (!t) return 'Vehicle registration number is required.';
  if (!REG_RE.test(t)) return 'Enter a valid vehicle registration number.';
  return null;
};

const validateBusPassId = (v) => {
  const t = (v || '').trim();
  if (!t) return 'Pass ID is required.';
  if (!PASS_ID_RE.test(t)) return 'Enter a valid Bus ID in the format BP-1001.';
  return null;
};

const validateValidTill = (v) => {
  if (!v) return 'Valid Till Date is required.';
  const selected = new Date(v + 'T00:00:00');
  const today    = new Date(); today.setHours(0,0,0,0);
  if (selected < today) return 'Valid Till Date cannot be in the past.';
  return null;
};

// ==========================================
// DRIVERS CONTROLLERS
// ==========================================

// Get next auto-incremented Driver ID
exports.getNextDriverId = async (req, res) => {
  try {
    const latestDriver = await Driver.findOne().sort({ driverId: -1 });
    const nextId = latestDriver && typeof latestDriver.driverId === 'number' ? latestDriver.driverId + 1 : 101;
    res.json({ nextId });
  } catch (error) {
    console.error('Error getting next driver ID:', error);
    res.status(500).json({ message: 'Error retrieving next driver ID', error: error.message });
  }
};

// Get all drivers
exports.getDrivers = async (req, res) => {
  try {
    const drivers = await Driver.find().sort({ driverId: 1 });
    res.json(drivers);
  } catch (error) {
    console.error('Error fetching drivers:', error);
    res.status(500).json({ message: 'Failed to fetch drivers', error: error.message });
  }
};

// Create a new driver
exports.createDriver = async (req, res) => {
  try {
    let { driverId, name, phone, licenseNumber, status } = req.body;

    const nameErr = validateDriverName(name);
    if (nameErr) return res.status(400).json({ message: nameErr });

    const contactErr = validateContact(phone);
    if (contactErr) return res.status(400).json({ message: contactErr });

    const licenseErr = validateLicense(licenseNumber);
    if (licenseErr) return res.status(400).json({ message: licenseErr });

    // D12: duplicate license check (case-insensitive)
    const normalizedLicense = (licenseNumber || '').trim().toUpperCase();
    const dupLicense = await Driver.findOne({ licenseNumber: normalizedLicense });
    if (dupLicense) return res.status(400).json({ message: 'License number already exists.' });

    if (!driverId) {
      const latestDriver = await Driver.findOne().sort({ driverId: -1 });
      driverId = latestDriver && typeof latestDriver.driverId === 'number' ? latestDriver.driverId + 1 : 101;
    } else {
      driverId = Number(driverId);
    }

    // Check duplicate ID
    const existing = await Driver.findOne({ driverId });
    if (existing) {
      return res.status(400).json({ message: `Driver ID ${driverId} already exists.` });
    }

    const newDriver = new Driver({
      driverId,
      name: name.trim(),
      phone: (phone || '').trim(),
      licenseNumber: normalizedLicense,
      status: status || 'ACTIVE',
    });

    await newDriver.save();
    res.status(201).json({ message: 'Driver added successfully!', driver: newDriver });
  } catch (error) {
    console.error('Error creating driver:', error);
    res.status(500).json({ message: 'Failed to create driver', error: error.message });
  }
};

// Get single driver by ID
exports.getDriverById = async (req, res) => {
  try {
    const { id } = req.params;
    const driver = await Driver.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { driverId: isNaN(id) ? null : Number(id) }],
    });

    if (!driver) {
      return res.status(404).json({ message: 'Driver not found' });
    }

    res.json(driver);
  } catch (error) {
    console.error('Error fetching driver:', error);
    res.status(500).json({ message: 'Failed to fetch driver', error: error.message });
  }
};

// Update driver
exports.updateDriver = async (req, res) => {
  try {
    const { id } = req.params;
    const { driverId, name, phone, licenseNumber, status } = req.body;

    const driver = await Driver.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { driverId: isNaN(id) ? null : Number(id) }],
    });

    if (!driver) return res.status(404).json({ message: 'Driver not found' });

    // Validate updated fields
    if (name !== undefined) {
      const nameErr = validateDriverName(name);
      if (nameErr) return res.status(400).json({ message: nameErr });
    }
    if (phone !== undefined) {
      const contactErr = validateContact(phone);
      if (contactErr) return res.status(400).json({ message: contactErr });
    }
    if (licenseNumber !== undefined) {
      const licenseErr = validateLicense(licenseNumber);
      if (licenseErr) return res.status(400).json({ message: licenseErr });
      // D12: duplicate check — exclude current driver
      const normalizedLic = licenseNumber.trim().toUpperCase();
      const dupLic = await Driver.findOne({ licenseNumber: normalizedLic, _id: { $ne: driver._id } });
      if (dupLic) return res.status(400).json({ message: 'License number already exists.' });
    }

    if (driverId !== undefined) {
      const numId = Number(driverId);
      if (!isNaN(numId) && numId !== driver.driverId) {
        const existing = await Driver.findOne({ driverId: numId, _id: { $ne: driver._id } });
        if (existing) {
          return res.status(400).json({ message: `Driver ID ${numId} is already in use.` });
        }
        driver.driverId = numId;
      }
    }

    if (name !== undefined) driver.name = name.trim();
    if (phone !== undefined) driver.phone = (phone || '').trim();
    if (licenseNumber !== undefined) driver.licenseNumber = licenseNumber.trim().toUpperCase();
    if (status !== undefined) driver.status = status;

    await driver.save();
    res.json({ message: 'Driver updated successfully!', driver });
  } catch (error) {
    console.error('Error updating driver:', error);
    res.status(500).json({ message: 'Failed to update driver', error: error.message });
  }
};

// Delete driver
exports.deleteDriver = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Driver.findOneAndDelete({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { driverId: isNaN(id) ? null : Number(id) }],
    });

    if (!deleted) {
      return res.status(404).json({ message: 'Driver not found' });
    }

    res.json({ message: 'Driver deleted successfully' });
  } catch (error) {
    console.error('Error deleting driver:', error);
    res.status(500).json({ message: 'Failed to delete driver', error: error.message });
  }
};

// ==========================================
// VEHICLES CONTROLLERS
// ==========================================

// Get all vehicles
exports.getVehicles = async (req, res) => {
  try {
    const vehicles = await Vehicle.find().sort({ createdAt: -1 });
    res.json(vehicles);
  } catch (error) {
    console.error('Error fetching vehicles:', error);
    res.status(500).json({ message: 'Failed to fetch vehicles', error: error.message });
  }
};

// Get single vehicle by ID
exports.getVehicleById = async (req, res) => {
  try {
    const { id } = req.params;
    const vehicle = await Vehicle.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { vehicleId: id }],
    });

    if (!vehicle) {
      return res.status(404).json({ message: 'Vehicle not found' });
    }

    res.json(vehicle);
  } catch (error) {
    console.error('Error fetching vehicle:', error);
    res.status(500).json({ message: 'Failed to fetch vehicle', error: error.message });
  }
};

// Create a new vehicle
exports.createVehicle = async (req, res) => {
  try {
    const { vehicleId, name, vehicleNumber, capacity, status } = req.body;

    const idErr = validateVehicleId(vehicleId);
    if (idErr) return res.status(400).json({ message: idErr });

    const nameErr = validateVehicleName(name);
    if (nameErr) return res.status(400).json({ message: nameErr });

    // Imp-23 + D17: registration mandatory and valid
    const regErr = validateRegistration(vehicleNumber);
    if (regErr) return res.status(400).json({ message: regErr });

    const cleanVehicleId = vehicleId.toString().trim();
    const existing = await Vehicle.findOne({ vehicleId: cleanVehicleId });
    if (existing) return res.status(400).json({ message: `Vehicle ID '${cleanVehicleId}' already exists.` });

    // D15: duplicate registration check
    const normalizedReg = vehicleNumber.trim().toUpperCase();
    const dupReg = await Vehicle.findOne({ vehicleNumber: normalizedReg });
    if (dupReg) return res.status(400).json({ message: 'Vehicle registration number already exists.' });

    const newVehicle = new Vehicle({
      vehicleId: cleanVehicleId,
      name: name.trim(),
      vehicleNumber: normalizedReg,
      capacity: capacity ? Number(capacity) : 40,
      status: status || 'ACTIVE',
    });

    await newVehicle.save();
    res.status(201).json({ message: 'Vehicle added successfully!', vehicle: newVehicle });
  } catch (error) {
    console.error('Error creating vehicle:', error);
    res.status(500).json({ message: 'Failed to create vehicle', error: error.message });
  }
};

// Update vehicle
exports.updateVehicle = async (req, res) => {
  try {
    const { id } = req.params;
    const { vehicleId, name, vehicleNumber, capacity, status } = req.body;

    const vehicle = await Vehicle.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { vehicleId: id }],
    });

    if (!vehicle) return res.status(404).json({ message: 'Vehicle not found' });

    // Validate updated fields
    if (name !== undefined) {
      const nameErr = validateVehicleName(name);
      if (nameErr) return res.status(400).json({ message: nameErr });
    }
    if (vehicleNumber !== undefined) {
      const regErr = validateRegistration(vehicleNumber);
      if (regErr) return res.status(400).json({ message: regErr });
      // D15: duplicate reg — exclude self
      const normalizedReg = vehicleNumber.trim().toUpperCase();
      if (normalizedReg !== vehicle.vehicleNumber) {
        const dupReg = await Vehicle.findOne({ vehicleNumber: normalizedReg, _id: { $ne: vehicle._id } });
        if (dupReg) return res.status(400).json({ message: 'Vehicle registration number already exists.' });
      }
    }

    if (vehicleId !== undefined) {
      const cleanVehicleId = vehicleId.toString().trim();
      if (cleanVehicleId && cleanVehicleId !== vehicle.vehicleId) {
        const existing = await Vehicle.findOne({ vehicleId: cleanVehicleId, _id: { $ne: vehicle._id } });
        if (existing) {
          return res.status(400).json({ message: `Vehicle ID '${cleanVehicleId}' is already in use.` });
        }
        vehicle.vehicleId = cleanVehicleId;
      }
    }

    if (name !== undefined) vehicle.name = name.trim();
    if (vehicleNumber !== undefined) vehicle.vehicleNumber = vehicleNumber.trim().toUpperCase();
    if (capacity !== undefined) vehicle.capacity = Number(capacity) || 40;
    if (status !== undefined) vehicle.status = status;

    await vehicle.save();
    res.json({ message: 'Vehicle updated successfully!', vehicle });
  } catch (error) {
    console.error('Error updating vehicle:', error);
    res.status(500).json({ message: 'Failed to update vehicle', error: error.message });
  }
};

// Delete vehicle
exports.deleteVehicle = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Vehicle.findOneAndDelete({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { vehicleId: id }],
    });

    if (!deleted) {
      return res.status(404).json({ message: 'Vehicle not found' });
    }

    res.json({ message: 'Vehicle deleted successfully' });
  } catch (error) {
    console.error('Error deleting vehicle:', error);
    res.status(500).json({ message: 'Failed to delete vehicle', error: error.message });
  }
};

// ==========================================
// BUS ROUTES CONTROLLERS
// ==========================================

// Get next Route ID
exports.getNextRouteId = async (req, res) => {
  try {
    const latestRoute = await BusRoute.findOne().sort({ routeId: -1 });
    const nextId = latestRoute && typeof latestRoute.routeId === 'number' ? latestRoute.routeId + 1 : 1;
    res.json({ nextId });
  } catch (error) {
    console.error('Error getting next route ID:', error);
    res.status(500).json({ message: 'Error retrieving next route ID', error: error.message });
  }
};

// Get all bus routes
exports.getRoutes = async (req, res) => {
  try {
    const { search } = req.query;
    let query = {};

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      const numSearch = Number(search.trim());
      const conditions = [
        { routeName: regex },
        { driverName: regex },
        { vehicleName: regex },
        { stops: { $in: [regex] } },
      ];
      if (!isNaN(numSearch)) {
        conditions.push({ routeId: numSearch });
      }
      query = { $or: conditions };
    }

    let routes = await BusRoute.find(query).sort({ routeId: 1 });
    if ((!routes || routes.length === 0) && (!search || !search.trim())) {
      const defaultRoutes = [
        { routeId: 1, routeName: 'Campus Express', driverName: 'Ramesh Patil', vehicleName: 'Tata Starbus (MH-12-AB-1001)', fee: 1500, stops: ['Main Gate', 'Library', 'Hostel Block A', 'Engineering Bldg'], status: 'Visible' },
        { routeId: 2, routeName: 'City Metro Connector', driverName: 'Suresh More', vehicleName: 'Eicher Skyline (MH-12-CD-2002)', fee: 2000, stops: ['Central Metro', 'South Extension', 'Tech Park', 'North Gate'], status: 'Visible' },
        { routeId: 3, routeName: 'Suburban Shuttle', driverName: 'Vijay Shinde', vehicleName: 'Ashok Leyland (MH-12-EF-3003)', fee: 2500, stops: ['Railway Station', 'West Circle', 'Sports Complex', 'Campus'], status: 'Visible' },
      ];
      try {
        await BusRoute.insertMany(defaultRoutes);
        routes = await BusRoute.find(query).sort({ routeId: 1 });
      } catch (e) {
        routes = defaultRoutes;
      }
    }
    res.json(routes);
  } catch (error) {
    console.error('Error fetching bus routes:', error);
    res.status(500).json({ message: 'Failed to fetch bus routes', error: error.message });
  }
};

// Get single bus route
exports.getRouteById = async (req, res) => {
  try {
    const { id } = req.params;
    const route = await BusRoute.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { routeId: isNaN(id) ? null : Number(id) }],
    });

    if (!route) {
      return res.status(404).json({ message: 'Bus route not found' });
    }

    res.json(route);
  } catch (error) {
    console.error('Error fetching bus route:', error);
    res.status(500).json({ message: 'Failed to fetch bus route', error: error.message });
  }
};

// Create bus route
exports.createRoute = async (req, res) => {
  try {
    let { routeId, hasCustomName, routeName, driverId, driverName, vehicleId, vehicleName, stops, stopFees, fee, status } = req.body;

    if (routeId === undefined || routeId === null || routeId === '') {
      return res.status(400).json({ message: 'Route ID is required (number)' });
    }

    routeId = Number(routeId);
    if (isNaN(routeId)) {
      return res.status(400).json({ message: 'Route ID must be a valid number' });
    }

    // D2: validate custom route name on backend
    if (hasCustomName && routeName) {
      const nameErr = validateRouteName(routeName);
      if (nameErr) return res.status(400).json({ message: nameErr });
    }

    if (!driverName || !driverName.trim()) {
      return res.status(400).json({ message: 'Driver Name is required' });
    }

    if (!vehicleName || !vehicleName.trim()) {
      return res.status(400).json({ message: 'Vehicle Name is required' });
    }

    // Check duplicate route ID
    const existing = await BusRoute.findOne({ routeId });
    if (existing) {
      return res.status(400).json({ message: `Route ID ${routeId} already exists.` });
    }

    // Process stops array: clean up and filter empties
    let processedStops = [];
    if (Array.isArray(stops)) {
      processedStops = stops.map(s => String(s).trim()).filter(s => s.length > 0);
    } else if (typeof stops === 'string') {
      processedStops = stops.split(',').map(s => s.trim()).filter(s => s.length > 0);
    }

    // Process stopFees array
    let processedStopFees = [];
    if (Array.isArray(stopFees)) {
      processedStopFees = stopFees
        .filter(sf => sf && typeof sf === 'object' && sf.name && String(sf.name).trim())
        .map(sf => ({ name: String(sf.name).trim(), fee: Number(sf.fee) || 0 }));
    }

    const newRoute = new BusRoute({
      routeId,
      hasCustomName: Boolean(hasCustomName),
      routeName: hasCustomName ? (routeName || '').trim() : '',
      driverId: driverId ? Number(driverId) : null,
      driverName: driverName.trim(),
      vehicleId: (vehicleId || '').toString().trim(),
      vehicleName: vehicleName.trim(),
      stops: processedStops,
      stopFees: processedStopFees,
      fee: fee !== undefined && fee !== null && fee !== '' ? Number(fee) : 0,
      status: status || 'Pending',
    });

    await newRoute.save();
    res.status(201).json({ message: 'Bus route created successfully!', route: newRoute });
  } catch (error) {
    console.error('Error creating bus route:', error);
    res.status(500).json({ message: 'Failed to create bus route', error: error.message });
  }
};

// Update bus route
exports.updateRoute = async (req, res) => {
  try {
    const { id } = req.params;
    let { routeId, hasCustomName, routeName, driverId, driverName, vehicleId, vehicleName, stops, stopFees, fee, status } = req.body;

    const route = await BusRoute.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { routeId: isNaN(id) ? null : Number(id) }],
    });

    if (!route) {
      return res.status(404).json({ message: 'Bus route not found' });
    }

    if (routeId !== undefined) {
      const numId = Number(routeId);
      if (!isNaN(numId) && numId !== route.routeId) {
        const existing = await BusRoute.findOne({ routeId: numId, _id: { $ne: route._id } });
        if (existing) {
          return res.status(400).json({ message: `Route ID ${numId} is already in use.` });
        }
        route.routeId = numId;
      }
    }

    if (hasCustomName !== undefined) {
      route.hasCustomName = Boolean(hasCustomName);
      route.routeName = route.hasCustomName ? (routeName || '').trim() : '';
    } else if (routeName !== undefined) {
      route.routeName = (routeName || '').trim();
    }

    if (driverName !== undefined) route.driverName = driverName.trim();
    if (driverId !== undefined) route.driverId = driverId ? Number(driverId) : null;
    if (vehicleName !== undefined) route.vehicleName = vehicleName.trim();
    if (vehicleId !== undefined) route.vehicleId = (vehicleId || '').toString().trim();
    if (fee !== undefined && fee !== null && fee !== '') {
      route.fee = Number(fee) || 0;
    } else if (fee === '' || fee === null) {
      route.fee = 0;
    }
    if (status !== undefined) route.status = status;

    if (stops !== undefined) {
      let processedStops = [];
      if (Array.isArray(stops)) {
        processedStops = stops.map(s => String(s).trim()).filter(s => s.length > 0);
      } else if (typeof stops === 'string') {
        processedStops = stops.split(',').map(s => s.trim()).filter(s => s.length > 0);
      }
      route.stops = processedStops;
    }

    // Process stopFees updates
    if (stopFees !== undefined) {
      let processedStopFees = [];
      if (Array.isArray(stopFees)) {
        processedStopFees = stopFees
          .filter(sf => sf && typeof sf === 'object' && sf.name && String(sf.name).trim())
          .map(sf => ({ name: String(sf.name).trim(), fee: Number(sf.fee) || 0 }));
      }
      route.stopFees = processedStopFees;
    }

    await route.save();
    res.json({ message: 'Bus route updated successfully!', route });
  } catch (error) {
    console.error('Error updating bus route:', error);
    res.status(500).json({ message: 'Failed to update bus route', error: error.message });
  }
};

// Delete bus route
exports.deleteRoute = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await BusRoute.findOneAndDelete({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { routeId: isNaN(id) ? null : Number(id) }],
    });

    if (!deleted) {
      return res.status(404).json({ message: 'Bus route not found' });
    }

    res.json({ message: 'Bus route deleted successfully' });
  } catch (error) {
    console.error('Error deleting bus route:', error);
    res.status(500).json({ message: 'Failed to delete bus route', error: error.message });
  }
};

// ==========================================
// BUS PASSES CONTROLLERS
// ==========================================

// Get next Pass ID suggestion
exports.getNextPassId = async (req, res) => {
  try {
    const latestPass = await BusPass.findOne().sort({ createdAt: -1 });
    let nextNum = 1001;
    if (latestPass && latestPass.passId) {
      const match = latestPass.passId.match(/\d+/);
      if (match) {
        nextNum = parseInt(match[0], 10) + 1;
      }
    }
    res.json({ nextPassId: `BP-${nextNum}` });
  } catch (error) {
    console.error('Error getting next pass ID:', error);
    res.status(500).json({ message: 'Error retrieving next pass ID', error: error.message });
  }
};

// Get all bus passes
exports.getPasses = async (req, res) => {
  try {
    // Defect 2: students see only their own passes; admins see all
    let filter = {};
    if (req.user && req.user.role === 'STUDENT') {
      const prn = req.user.prn;
      if (!prn) return res.status(403).json({ message: 'Student PRN not found in token.' });
      filter = {
        $or: [{ studentId: prn }, { studentId: prn.trim().toUpperCase() }, { studentId: prn.trim().toLowerCase() }],
      };
    }
    const passes = await BusPass.find(filter).sort({ createdAt: -1 });
    res.json(passes);
  } catch (error) {
    console.error('Error fetching bus passes:', error);
    res.status(500).json({ message: 'Failed to fetch bus passes', error: error.message });
  }
};

// Get single bus pass
exports.getPassById = async (req, res) => {
  try {
    const { id } = req.params;
    const pass = await BusPass.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { passId: id }],
    });

    if (!pass) {
      return res.status(404).json({ message: 'Bus pass not found' });
    }

    res.json(pass);
  } catch (error) {
    console.error('Error fetching bus pass:', error);
    res.status(500).json({ message: 'Failed to fetch bus pass', error: error.message });
  }
};

// Verify / Lookup student by PRN
exports.verifyStudentByPRN = async (req, res) => {
  try {
    const { prn } = req.params;
    if (!prn || !prn.trim()) {
      return res.status(400).json({ valid: false, message: 'PRN is required' });
    }

    const cleanPRN = prn.trim();
    const student = await Student.findOne({
      $or: [
        { prn: cleanPRN.toUpperCase() },
        { prn: cleanPRN },
        { prn: new RegExp(`^${cleanPRN}$`, 'i') },
      ],
    });

    if (!student) {
      return res.status(404).json({
        valid: false,
        message: `Student with PRN '${cleanPRN}' was not found in the student directory.`,
      });
    }

    res.json({
      valid: true,
      student: {
        _id: student._id,
        prn: student.prn,
        name: student.name,
        class: student.class,
        division: student.division,
        degree: student.degree,
      },
    });
  } catch (error) {
    console.error('Error verifying student PRN:', error);
    res.status(500).json({ valid: false, message: 'Server error verifying student PRN', error: error.message });
  }
};

// Create bus pass
exports.createPass = async (req, res) => {
  try {
    let { passId, studentId, studentName, routeId, fromStop, toStop, paymentStatus, validTill } = req.body;

    if (!passId || !passId.toString().trim()) {
      return res.status(400).json({ message: 'Pass ID is required' });
    }

    // D18/D19: Bus Pass ID format
    const passIdErr = validateBusPassId(passId);
    if (passIdErr) return res.status(400).json({ message: passIdErr });

    if (!studentId || !studentId.toString().trim()) {
      return res.status(400).json({ message: 'Student ID / PRN is required' });
    }
    if (routeId === undefined || routeId === null || routeId === '') {
      return res.status(400).json({ message: 'Route selection is required' });
    }
    if (!fromStop || !fromStop.trim()) {
      return res.status(400).json({ message: 'From Stop is required' });
    }
    if (!validTill) {
      return res.status(400).json({ message: 'Valid Till date is required' });
    }

    // D20: reject past dates
    const dateErr = validateValidTill(validTill);
    if (dateErr) return res.status(400).json({ message: dateErr });

    const cleanPassId = passId.toString().trim();
    const existing = await BusPass.findOne({ passId: cleanPassId });
    if (existing) {
      return res.status(400).json({ message: `Pass ID '${cleanPassId}' already exists.` });
    }

    // Verify student exists by PRN
    const cleanStudentId = studentId.toString().trim();
    const student = await Student.findOne({
      $or: [
        { prn: cleanStudentId.toUpperCase() },
        { prn: cleanStudentId },
        { prn: new RegExp(`^${cleanStudentId}$`, 'i') },
      ],
    });

    if (!student) {
      return res.status(400).json({
        message: `Student with PRN '${cleanStudentId}' does not exist in student records. Please enter a valid enrolled student PRN.`,
      });
    }

    const newPass = new BusPass({
      passId: cleanPassId,
      studentId: student.prn,
      studentName: student.name,
      routeId: Number(routeId),
      fromStop: fromStop.trim(),
      toStop: (toStop || 'University Campus').trim(),
      paymentStatus: paymentStatus || 'PAID',
      validTill: new Date(validTill),
    });

    // Defect 4: reject if the selected route is inactive
    const selectedRoute = await BusRoute.findOne({ routeId: Number(routeId) }).lean();
    if (!selectedRoute) {
      return res.status(400).json({ message: 'Selected route does not exist.' });
    }
    if ((selectedRoute.status || '').toUpperCase() === 'INACTIVE') {
      return res.status(400).json({ message: 'Cannot create Bus Pass. The selected route is inactive.' });
    }

    await newPass.save();

    // Defect 3: notify the student about their new bus pass (with duplicate guard)
    try {
      const dupNotif = await Notification.findOne({
        studentId: student.prn,
        'metadata.passId': cleanPassId,
        'metadata.event': 'BUS_PASS_CREATED',
      }).lean();
      if (!dupNotif) {
        await createNotification(
          student.prn,
          'announcement',
          'Bus Pass Issued',
          `Your Bus Pass (${cleanPassId}) has been issued for Route #${routeId}${selectedRoute.routeName ? ' — ' + selectedRoute.routeName : ''}. Boarding from: ${fromStop.trim()}. Valid till: ${new Date(validTill).toLocaleDateString('en-IN')}.`,
          { passId: cleanPassId, routeId: Number(routeId), event: 'BUS_PASS_CREATED' }
        );
      }
    } catch (notifErr) {
      console.error('Bus pass creation notification error (non-fatal):', notifErr.message);
    }

    // ── Auto-create FeePayment record when pass is issued as PENDING ───────
    // This ensures the student can pay through the existing Fee Payment module.
    // Prevents duplicate records if one already exists for this student + route.
    if ((paymentStatus || 'PAID') === 'PENDING') {
      try {
        const FeePayment = require('../models/FeePayment');
        const route = await BusRoute.findOne({ routeId: Number(routeId) }).lean();
        const routeTitle = (route?.routeName && route.routeName.trim())
          ? route.routeName.trim()
          : `Route #${routeId}`;
        const transportFeeTitle = `Transport Fee – ${routeTitle}`;
        const feeAmount = route?.fee || 0;

        // Idempotent: skip if a transport fee record already exists for this student
        const existing = await FeePayment.findOne({
          prn: student.prn,
          feeType: { $regex: `Route #${routeId}|${routeTitle}`, $options: 'i' },
        });

        if (!existing && feeAmount > 0) {
          await FeePayment.create({
            prn: student.prn,
            studentName: student.name,
            class: student.class || 'N/A',
            division: student.division || '',
            degree: student.degree || 'N/A',
            academicYear: new Date().getFullYear() + '-' + (new Date().getFullYear() + 1),
            semester: 'Transport',
            feeType: transportFeeTitle,
            totalFeeAmount: feeAmount,
            discountAmount: 0,
            paidAmount: 0,
            remainingAmount: feeAmount,
            status: 'PENDING',
          });
        }
      } catch (feeErr) {
        // Non-fatal — pass was already saved
        console.error('Auto FeePayment record creation error (non-fatal):', feeErr.message);
      }
    }
    // ── End Auto FeePayment ────────────────────────────────────────────────

    res.status(201).json({ message: 'Bus Pass issued successfully!', pass: newPass });
  } catch (error) {
    console.error('Error creating bus pass:', error);
    res.status(500).json({ message: 'Failed to create bus pass', error: error.message });
  }
};

// Update bus pass
exports.updatePass = async (req, res) => {
  try {
    const { id } = req.params;
    let { passId, studentId, studentName, routeId, fromStop, toStop, paymentStatus, validTill } = req.body;

    const pass = await BusPass.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { passId: id }],
    });

    if (!pass) {
      return res.status(404).json({ message: 'Bus pass not found' });
    }

    if (passId !== undefined) {
      const cleanPassId = passId.toString().trim();
      if (cleanPassId && cleanPassId !== pass.passId) {
        const existing = await BusPass.findOne({ passId: cleanPassId, _id: { $ne: pass._id } });
        if (existing) {
          return res.status(400).json({ message: `Pass ID '${cleanPassId}' is already in use.` });
        }
        pass.passId = cleanPassId;
      }
    }

    if (studentId !== undefined) {
      const cleanStudentId = studentId.toString().trim();
      const student = await Student.findOne({
        $or: [
          { prn: cleanStudentId.toUpperCase() },
          { prn: cleanStudentId },
          { prn: new RegExp(`^${cleanStudentId}$`, 'i') },
        ],
      });

      if (!student) {
        return res.status(400).json({
          message: `Student with PRN '${cleanStudentId}' does not exist in student records.`,
        });
      }

      pass.studentId = student.prn;
      pass.studentName = student.name;
    }

    if (routeId !== undefined) pass.routeId = Number(routeId);
    if (fromStop !== undefined) pass.fromStop = fromStop.trim();
    if (toStop !== undefined) pass.toStop = toStop.trim();
    if (paymentStatus !== undefined) pass.paymentStatus = paymentStatus;
    if (validTill !== undefined) {
      const dateErr = validateValidTill(validTill);
      if (dateErr) return res.status(400).json({ message: dateErr });
      pass.validTill = new Date(validTill);
    }

    await pass.save();
    res.json({ message: 'Bus pass updated successfully!', pass });
  } catch (error) {
    console.error('Error updating bus pass:', error);
    res.status(500).json({ message: 'Failed to update bus pass', error: error.message });
  }
};

// Delete bus pass
exports.deletePass = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await BusPass.findOneAndDelete({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { passId: id }],
    });

    if (!deleted) {
      return res.status(404).json({ message: 'Bus pass not found' });
    }

    res.json({ message: 'Bus pass deleted successfully' });
  } catch (error) {
    console.error('Error deleting bus pass:', error);
    res.status(500).json({ message: 'Failed to delete bus pass', error: error.message });
  }
};

// ==========================================
// STUDENT — SELF-SERVICE REGISTRATION
// POST /api/transport/register
// Body: { routeId, stopName }
// Creates a BusPass (PENDING) + FeePayment record for the student.
// ==========================================
exports.registerTransport = async (req, res) => {
  try {
    const FeePayment = require('../models/FeePayment');
    const User = require('../models/User');

    // 1. Resolve student PRN from JWT
    let prn = req.user?.prn || null;
    if (!prn && req.user?.id) {
      const userDoc = await User.findById(req.user.id).lean();
      prn = userDoc?.prn || null;
    }
    if (!prn) return res.status(400).json({ message: 'Could not resolve student PRN from token.' });
    prn = prn.trim().toUpperCase();

    // 2. Find the student record
    const student = await Student.findOne({
      $or: [{ prn }, { prn: prn.toLowerCase() }, { prn: new RegExp(`^${prn}$`, 'i') }],
    }).lean();
    if (!student) return res.status(404).json({ message: 'Student record not found.' });

    // 3. Validate route & stop
    const { routeId, stopName } = req.body;
    if (!routeId) return res.status(400).json({ message: 'Route ID is required.' });
    if (!stopName || !String(stopName).trim()) return res.status(400).json({ message: 'Stop name is required.' });

    const route = await BusRoute.findOne({ routeId: Number(routeId) }).lean();
    if (!route) return res.status(404).json({ message: 'Bus route not found.' });

    const cleanStop = String(stopName).trim();
    // Look up the stop fee from stopFees array
    const stopEntry = (route.stopFees || []).find(sf => sf.name.toLowerCase() === cleanStop.toLowerCase());
    // Fallback: if stopFees is empty, check the stops array and use route base fee
    const stopExists = stopEntry || (route.stops || []).some(s => s.toLowerCase() === cleanStop.toLowerCase());
    if (!stopExists) return res.status(400).json({ message: `Stop "${cleanStop}" is not on this route.` });

    // CRITICAL: Stop fee = final payable. Do NOT add route base fee.
    const finalFee = stopEntry ? stopEntry.fee : (route.fee || 0);
    if (finalFee <= 0) return res.status(400).json({ message: 'No fee configured for this stop.' });

    // 4. Check for existing pass (idempotent)
    // Global check: reject if the student already has a PAID pass on ANY route.
    const existingActivePass = await BusPass.findOne({
      $or: [{ studentId: prn }, { studentId: prn.toLowerCase() }],
      paymentStatus: 'PAID',
    }).lean();
    if (existingActivePass) {
      return res.status(400).json({
        message: `You already have an active Bus Pass (${existingActivePass.passId}) on Route #${existingActivePass.routeId}. A student can only hold one active bus pass at a time.`,
        pass: existingActivePass,
        alreadyPaid: true,
      });
    }

    // Per-route check: allow resuming a pending registration on the same route.
    const existingPass = await BusPass.findOne({
      $or: [{ studentId: prn }, { studentId: prn.toLowerCase() }],
      routeId: Number(routeId),
    }).lean();

    if (existingPass && existingPass.paymentStatus === 'PAID') {
      return res.status(400).json({
        message: 'You already have a paid Bus Pass for this route.',
        pass: existingPass,
        alreadyPaid: true,
      });
    }

    if (existingPass && existingPass.paymentStatus === 'PENDING') {
      // Return the existing pending pass + fee record
      const existingFee = await FeePayment.findOne({
        prn,
        feeType: { $regex: /transport/i },
        status: { $ne: 'PAID' },
      }).sort({ updatedAt: -1 }).lean();
      return res.status(200).json({
        message: 'You already have a pending registration. Proceed to payment.',
        pass: existingPass,
        feeRecord: existingFee || null,
        alreadyPending: true,
      });
    }

    // 5. Generate next passId
    const latestPass = await BusPass.findOne().sort({ createdAt: -1 });
    let nextNum = 1001;
    if (latestPass?.passId) {
      const m = latestPass.passId.match(/\d+/);
      if (m) nextNum = parseInt(m[0], 10) + 1;
    }
    const passId = `BP-${nextNum}`;
    // Ensure no collision
    const dupPass = await BusPass.findOne({ passId });
    if (dupPass) {
      nextNum += 1;
    }
    const finalPassId = dupPass ? `BP-${nextNum}` : passId;

    // 6. Create BusPass with PENDING status
    const validTill = new Date();
    validTill.setFullYear(validTill.getFullYear() + 1);

    const routeTitle = (route.routeName && route.routeName.trim()) ? route.routeName.trim() : `Route #${route.routeId}`;
    const academicYear = `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`;

    const newPass = new BusPass({
      passId: finalPassId,
      studentId: prn,
      studentName: student.name,
      routeId: Number(routeId),
      routeName: routeTitle,
      fromStop: cleanStop,
      toStop: 'University Campus',
      stopFee: finalFee,
      status: 'PENDING',
      paymentStatus: 'PENDING',
      degree: student.degree || '',
      academicYear,
      validTill,
    });
    await newPass.save();

    // 7. Create FeePayment record
    const transportFeeTitle = `Transport Fee – ${routeTitle}`;
    const existingFeeCheck = await FeePayment.findOne({
      prn,
      feeType: { $regex: routeTitle, $options: 'i' },
      status: { $ne: 'PAID' },
    });

    let feeRecord = existingFeeCheck;
    if (!feeRecord) {
      feeRecord = await FeePayment.create({
        prn,
        studentName: student.name,
        class: student.class || 'N/A',
        division: student.division || '',
        degree: student.degree || 'N/A',
        academicYear,
        semester: 'Transport',
        feeType: transportFeeTitle,
        totalFeeAmount: finalFee,
        discountAmount: 0,
        paidAmount: 0,
        remainingAmount: finalFee,
        status: 'PENDING',
      });
    }

    return res.status(201).json({
      message: 'Transport registration successful. Proceed to payment.',
      pass: newPass,
      feeRecord,
    });
  } catch (error) {
    console.error('Error registering transport:', error);
    res.status(500).json({ message: 'Failed to register transport', error: error.message });
  }
};

// ==========================================
// STUDENT — MY TRANSPORT (AUTHENTICATED)
// GET /api/transport/my-pass
// Returns the logged-in student's bus pass + route details.
// Identity comes exclusively from req.user (JWT); no PRN in query/body.
// ==========================================
exports.getMyPass = async (req, res) => {
  try {
    // JWT payload set by verifyToken: { id, email, role, adminType }
    // Student login also embeds prn via authController formatUserResponse.
    // We look up the student record by user._id or prn.
    const userId  = req.user?.id;
    const userPrn = req.user?.prn;

    // Find the User record to get the PRN (student login stores prn in JWT via User.prn)
    let prn = null;
    if (userPrn) {
      prn = userPrn.trim().toUpperCase();
    } else if (userId) {
      const User = require('../models/User');
      const userDoc = await User.findById(userId).lean();
      if (userDoc?.prn) prn = userDoc.prn.trim().toUpperCase();
    }

    if (!prn) {
      return res.status(400).json({ message: 'Could not resolve student PRN from token.' });
    }

    // Fetch all available routes for the student page
    const allRoutes = await BusRoute.find({ status: { $in: ['ACTIVE', 'Visible', 'VISIBLE', 'Pending', 'PENDING'] } }).sort({ routeId: 1 }).lean();

    // Find ALL bus passes for this student — most recent first
    const allPasses = await BusPass.find({
      $or: [
        { studentId: prn },
        { studentId: prn.toLowerCase() },
        { studentId: new RegExp(`^${prn}$`, 'i') },
      ],
    }).sort({ createdAt: -1 }).lean();

    if (!allPasses || allPasses.length === 0) {
      return res.status(200).json({ assigned: false, message: 'No bus pass assigned to your account.', routes: allRoutes });
    }

    // Prefer the most recent PAID pass; fall back to the most recent PENDING pass
    const paidPass = allPasses.find(p => p.paymentStatus === 'PAID');
    const pendingPass = allPasses.find(p => p.paymentStatus === 'PENDING');
    const pass = paidPass || pendingPass || allPasses[0];

    // Fetch the full route details for the primary pass
    const route = await BusRoute.findOne({ routeId: pass.routeId }).lean();

    // Fetch the fee payment record for this student + transport fee type
    const FeePayment = require('../models/FeePayment');
    let transportFeeRecord = await FeePayment.findOne({
      prn: prn,
      $or: [
        { feeType: { $regex: /transport/i } },
        { feeType: { $regex: /bus/i } },
        { feeType: { $regex: `Route #${pass.routeId}` } },
      ],
      status: { $ne: 'PAID' },
    }).sort({ updatedAt: -1 }).lean();

    // If primary pass is PAID, also look for a PAID fee record
    if (!transportFeeRecord) {
      transportFeeRecord = await FeePayment.findOne({
        prn: prn,
        $or: [
          { feeType: { $regex: /transport/i } },
          { feeType: { $regex: /bus/i } },
          { feeType: { $regex: `Route #${pass.routeId}` } },
        ],
      }).sort({ updatedAt: -1 }).lean();
    }

    // Broaden search if still not found — look for any fee record matching route name
    if (!transportFeeRecord && route) {
      const routeTitle = route.routeName || `Route #${route.routeId}`;
      transportFeeRecord = await FeePayment.findOne({
        prn: prn,
        feeType: { $regex: routeTitle, $options: 'i' },
      }).sort({ updatedAt: -1 }).lean();
    }

    return res.status(200).json({
      assigned: true,
      pass,
      passes: allPasses,
      route: route || null,
      feeRecord: transportFeeRecord || null,
      routes: allRoutes,
    });
  } catch (error) {
    console.error('Error fetching student transport pass:', error);
    res.status(500).json({ message: 'Failed to fetch your transport details', error: error.message });
  }
};
