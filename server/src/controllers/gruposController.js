const { Op } = require('sequelize');
const { Persona, User } = require('../models');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

const DEFAULT_CONTROL = {
  presidencia: false,
  consejeroSalaAuxiliar: false,
  lecturaLibro: false,
  lecturaAtalaya: false,
};

function normalizeControl(raw, privilegio) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const puedePresidir = privilegio === 'anciano' || privilegio === 'siervo_ministerial';
  return {
    presidencia: puedePresidir ? Boolean(obj.presidencia) : false,
    consejeroSalaAuxiliar: puedePresidir ? Boolean(obj.consejeroSalaAuxiliar) : false,
    lecturaLibro: Boolean(obj.lecturaLibro),
    lecturaAtalaya: Boolean(obj.lecturaAtalaya),
  };
}

// GET /api/grupos
exports.getGrupos = catchAsync(async (req, res) => {
  const [user, varonesRaw] = await Promise.all([
    User.findByPk(req.user.id, { attributes: ['id', 'cantidadGrupos'] }),
    Persona.findAll({
      where: { userId: req.user.id, genero: 'M', activo: true },
      order: [['nombre', 'ASC']],
    }),
  ]);

  const maxGrupoAsignado = varonesRaw.reduce((max, p) => (p.grupo && p.grupo > max ? p.grupo : max), 0);
  const cantidadGrupos = Math.max(user?.cantidadGrupos || 3, maxGrupoAsignado, 1);

  const varones = varonesRaw.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    privilegio: p.privilegio,
    grupo: p.grupo ?? null,
    controlGrupos: normalizeControl(p.controlGrupos, p.privilegio),
  }));

  res.status(200).json({
    status: 'success',
    cantidadGrupos,
    varones,
  });
});

// PATCH /api/grupos/config
exports.updateConfig = catchAsync(async (req, res, next) => {
  const cantidad = Number(req.body.cantidadGrupos);
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 20) {
    return next(new AppError('La cantidad de grupos debe ser un número entero entre 1 y 20.', 400));
  }

  await User.update(
    { cantidadGrupos: cantidad },
    { where: { id: req.user.id } }
  );

  // Si se redujo la cantidad de grupos, quitar el grupo a quienes tenían un número mayor
  await Persona.update(
    { grupo: null },
    {
      where: {
        userId: req.user.id,
        grupo: { [Op.gt]: cantidad },
      },
    }
  );

  res.status(200).json({
    status: 'success',
    cantidadGrupos: cantidad,
  });
});

// PATCH /api/grupos/varones/:id
exports.updateVaron = catchAsync(async (req, res, next) => {
  const persona = await Persona.findOne({
    where: { id: req.params.id, userId: req.user.id, genero: 'M' },
  });
  if (!persona) return next(new AppError('Varón no encontrado.', 404));

  const updates = {};

  if (req.body.grupo !== undefined) {
    if (req.body.grupo === null || req.body.grupo === '') {
      updates.grupo = null;
    } else {
      const numGrupo = Number(req.body.grupo);
      if (!Number.isInteger(numGrupo) || numGrupo < 1 || numGrupo > 20) {
        return next(new AppError('Número de grupo inválido.', 400));
      }
      updates.grupo = numGrupo;
    }
  }

  if (req.body.controlGrupos !== undefined) {
    const current = normalizeControl(persona.controlGrupos, persona.privilegio);
    const merged = {
      ...current,
      ...req.body.controlGrupos,
    };
    updates.controlGrupos = normalizeControl(merged, persona.privilegio);
  }

  await persona.update(updates);

  res.status(200).json({
    status: 'success',
    varon: {
      id: persona.id,
      nombre: persona.nombre,
      privilegio: persona.privilegio,
      grupo: persona.grupo ?? null,
      controlGrupos: normalizeControl(persona.controlGrupos, persona.privilegio),
    },
  });
});

// POST /api/grupos/reiniciar
exports.reiniciarCasillas = catchAsync(async (req, res) => {
  const { grupo } = req.body || {};
  const where = { userId: req.user.id, genero: 'M' };

  if (grupo === 'sin_grupo') {
    where.grupo = null;
  } else if (grupo !== undefined && grupo !== null && grupo !== '' && grupo !== 'todos') {
    where.grupo = Number(grupo);
  }

  await Persona.update(
    { controlGrupos: DEFAULT_CONTROL },
    { where }
  );

  res.status(200).json({
    status: 'success',
    message: 'Casillas reiniciadas correctamente.',
  });
});
