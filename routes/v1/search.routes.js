import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import { searchAllSchema } from "../../validations/search.validation.js";
import { search } from "../../controllers/search.controller.js";

const router = Router();
router.get("/", validate(searchAllSchema), search);
export default router;
