const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const { PROFILE_SHEET, ACTIVITY_COLUMNS } = require('../config/constants');
const { readSheet, ensureColumn, updateMappedRow } = require('../services/sheetsService');
const { equalsIgnoreCase, normalizeText } = require('../utils/text');

const router = express.Router();
router.use(authMiddleware);

const PHOTO_COLUMN = 'Foto';
const DEFAULT_PHOTO_MARKER = '__default__';
const MAX_PHOTO_LENGTH = 45000;
const PHOTO_DATA_URL_PATTERN = /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i;

function isSim(value) {
  return normalizeText(value).toLowerCase() === 'sim';
}

function activityValue(row, key) {
  if (key !== 'Telefone') return row?.[key];
  return row?.Telefone || row?.['Registro Telefone'] || row?.['Registro de Telefone'] || '';
}

router.get('/me', async (req, res) => {
  try {
    await ensureColumn(PROFILE_SHEET, 'Senha');
    await ensureColumn(PROFILE_SHEET, PHOTO_COLUMN);
    for (const activity of ACTIVITY_COLUMNS) {
      await ensureColumn(PROFILE_SHEET, activity);
    }
    const { rows } = await readSheet(PROFILE_SHEET);
    const profile = rows.find((row) => equalsIgnoreCase(row.Atendente, req.user.nome));

    if (!profile || profile.Ativo !== 'Sim') {
      return res.status(404).json({ error: 'Perfil não encontrado ou inativo' });
    }

    const atividades = ACTIVITY_COLUMNS.filter((key) => isSim(activityValue(profile, key)));

    return res.json({
      nome: profile.Atendente,
      ramal: profile.Ramal,
      foto: normalizeText(profile[PHOTO_COLUMN]),
      role: normalizeText(profile.Role).toLowerCase(),
      atividades,
      flags: ACTIVITY_COLUMNS.reduce((acc, key) => {
        acc[key] = isSim(activityValue(profile, key)) ? 'Sim' : 'Não';
        return acc;
      }, {})
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

router.put('/me/photo', async (req, res) => {
  try {
    const photo = normalizeText(req.body?.photo);
    const isDefaultPhoto = photo === DEFAULT_PHOTO_MARKER;
    if (photo && !isDefaultPhoto && (!PHOTO_DATA_URL_PATTERN.test(photo) || photo.length > MAX_PHOTO_LENGTH)) {
      return res.status(400).json({
        error: 'Foto inválida. Use uma imagem JPG, PNG ou WebP de até 45 KB após o processamento.'
      });
    }

    await ensureColumn(PROFILE_SHEET, PHOTO_COLUMN);
    const { rows } = await readSheet(PROFILE_SHEET, { forceRefresh: true });
    const profile = rows.find((row) => equalsIgnoreCase(row.Atendente, req.user.nome));

    if (!profile || profile.Ativo !== 'Sim') {
      return res.status(404).json({ error: 'Perfil não encontrado ou inativo' });
    }

    await updateMappedRow(PROFILE_SHEET, profile._rowIndex, {
      ...profile,
      [PHOTO_COLUMN]: photo
    });

    return res.json({ ok: true, foto: photo });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

module.exports = router;
