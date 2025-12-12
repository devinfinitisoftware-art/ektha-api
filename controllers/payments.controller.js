import { Payment } from "../models/Payment.js";

export async function listMyPayments(req, res) {
  const role = req.query.role || req.user.role;
  const filter =
    role === "counselor"
      ? { counselorId: req.user._id }
      : { studentId: req.user._id };

  const items = await Payment.find(filter)
    .populate('studentId', 'name email avatar')
    .populate('counselorId', 'name email avatar')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  const transformedItems = items.map(item => {
    const baseItem = {
      ...item,
      student: role === "counselor" ? {
        _id: item.studentId._id,
        name: item.studentId.name,
        email: item.studentId.email,
        avatar: item.studentId.avatar
      } : undefined,
      counselor: role === "student" ? {
        _id: item.counselorId._id,
        name: item.counselorId.name,
        email: item.counselorId.email,
        avatar: item.counselorId.avatar
      } : undefined
    };
    
    // Remove populated fields to avoid duplication
    delete baseItem.studentId;
    delete baseItem.counselorId;
    
    return baseItem;
  });

  res.json({ items: transformedItems, role });
}

export async function adminListPayments(req, res) {
  const { status } = req.query;
  const filter = {};
  if (status) filter.status = status;

  const items = await Payment.find(filter)
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  res.json({ items });
}

export async function adminGetPayment(req, res) {
  const doc = await Payment.findById(req.params.id)
    .populate('studentId', 'fullName email avatar phoneNumber') 
    .populate('counselorId', 'fullName email avatar phoneNumber specialization') 
    .lean();
  
  if (!doc) return res.status(404).json({ error: "NOT_FOUND" });
  
  const transformedDoc = {
    ...doc,
    student: doc.studentId ? {
      _id: doc.studentId._id,
      fullName: doc.studentId.fullName,
      email: doc.studentId.email,
      avatar: doc.studentId.avatar,
      phoneNumber: doc.studentId.phoneNumber
    } : null,
    counselor: doc.counselorId ? {
      _id: doc.counselorId._id,
      fullName: doc.counselorId.fullName,
      email: doc.counselorId.email,
      avatar: doc.counselorId.avatar,
      phoneNumber: doc.counselorId.phoneNumber,
      specialization: doc.counselorId.specialization
    } : null
  };
  
  // Remove the original populated fields to avoid duplication
  delete transformedDoc.studentId;
  delete transformedDoc.counselorId;
  
  res.json(transformedDoc);
}
