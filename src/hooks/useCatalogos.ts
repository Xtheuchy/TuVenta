import { useState, useEffect } from 'react';
import { categoryRepository } from '../database/repositories/categoryRepository';
import { measurementUnitRepository } from '../database/repositories/measurementUnitRepository';
import type { Category, MeasurementUnit } from '../types/models';

export function useCategorias() {
  const [categorias, setCategorias] = useState<Category[]>([]);
  useEffect(() => {
    categoryRepository.findAll()
      .then(setCategorias)
      .catch(err => console.warn('Error al cargar categorias:', err));
  }, []);
  return { categorias };
}

export function useMeasurementUnits() {
  const [units, setUnits] = useState<MeasurementUnit[]>([]);
  useEffect(() => {
    measurementUnitRepository.findAll()
      .then(setUnits)
      .catch(err => console.warn('Error al cargar unidades de medida:', err));
  }, []);
  return { units };
}
