const express = require('express');
const gruposController = require('../controllers/gruposController');
const { protect } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(protect);

router.get('/', gruposController.getGrupos);
router.patch('/config', gruposController.updateConfig);
router.patch('/varones/:id', gruposController.updateVaron);
router.post('/reiniciar', gruposController.reiniciarCasillas);

module.exports = router;
