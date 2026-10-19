import express from 'express';
import { InstanceController } from '../controllers/InstanceController.js';

export const router = express.Router();

router.post('/init', InstanceController.create);
router.get('/list', InstanceController.list);
router.get('/info', InstanceController.info);
router.get('/verify', InstanceController.verify);
router.delete('/delete', InstanceController.delete);
