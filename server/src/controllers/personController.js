const { Persona } = require('../models');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

// Todas las rutas aquí están protegidas y siempre filtran por req.user.id
// (cada usuario/congregación solo ve y gestiona su propio personal)

// GET /api/personas
exports.getAllPersonas = catchAsync(async (req, res) => {
  const personas = await Persona.findAll({
    where: { userId: req.user.id },
    order: [['nombre', 'ASC']],
  });
  res.status(200).json({ status: 'success', results: personas.length, personas });
});

// POST /api/personas
exports.createPersona = catchAsync(async (req, res, next) => {
  const { nombre, genero, privilegio, habilitaciones, apoyaAcomodador, acomodadorConsideraciones, grupo } = req.body;
  if (!nombre || !genero) {
    return next(new AppError('Nombre y género son obligatorios.', 400));
  }

  const persona = await Persona.create({
    userId: req.user.id,
    nombre,
    genero,
    privilegio,
    habilitaciones: habilitaciones || [],
    apoyaAcomodador: apoyaAcomodador || false,
    acomodadorConsideraciones: acomodadorConsideraciones || {},
    grupo: grupo !== undefined ? (grupo ? Number(grupo) : null) : null,
  });

  res.status(201).json({ status: 'success', persona });
});

// PATCH /api/personas/:id
exports.updatePersona = catchAsync(async (req, res, next) => {
  const {
    nombre,
    genero,
    privilegio,
    habilitaciones,
    activo,
    apoyaAcomodador,
    acomodadorConsideraciones,
    grupo,
    pasoSalaPrincipal,
    pasoSalaAuxiliar,
  } = req.body;
  const persona = await Persona.findOne({ where: { id: req.params.id, userId: req.user.id } });
  if (!persona) return next(new AppError('Persona no encontrada.', 404));

  const updateData = {
    nombre,
    genero,
    privilegio,
    habilitaciones,
    activo,
    apoyaAcomodador,
    acomodadorConsideraciones,
    pasoSalaPrincipal,
    pasoSalaAuxiliar,
  };
  if (grupo !== undefined) {
    updateData.grupo = grupo ? Number(grupo) : null;
  }

  await persona.update(updateData);

  res.status(200).json({ status: 'success', persona });
});

// POST /api/personas/reiniciar-salas
exports.reiniciarSalas = catchAsync(async (req, res) => {
  const { sala } = req.body || {}; // 'ambas' | 'principal' | 'auxiliar'
  const updateData = {};

  if (sala === 'principal') {
    updateData.pasoSalaPrincipal = false;
  } else if (sala === 'auxiliar') {
    updateData.pasoSalaAuxiliar = false;
  } else {
    updateData.pasoSalaPrincipal = false;
    updateData.pasoSalaAuxiliar = false;
  }

  await Persona.update(updateData, { where: { userId: req.user.id } });

  res.status(200).json({ status: 'success', message: 'Seguimiento de salas reiniciado.' });
});

// DELETE /api/personas/:id
exports.deletePersona = catchAsync(async (req, res, next) => {
  const persona = await Persona.findOne({ where: { id: req.params.id, userId: req.user.id } });
  if (!persona) return next(new AppError('Persona no encontrada.', 404));

  await persona.destroy();
  res.status(204).json({ status: 'success', data: null });
});
