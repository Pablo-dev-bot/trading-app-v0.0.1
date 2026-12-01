import {
  RiArrowLeftRightLine,
  RiArrowRightDownLine,
  RiArrowRightUpLine,
  RiQuestionLine,
  type RemixiconComponentType,
} from '@remixicon/react'
import type { Verdict } from '@/shared/types'

export interface VerdictMeta {
  label: string
  Icon: RemixiconComponentType
  /** Color del texto y del icono. */
  text: string
  /** Color de la barra de confianza. */
  bar: string
}

/**
 * Presentación de cada veredicto (Remix Icon). El icono indica la dirección (sube / baja /
 * lateral), así la lectura no depende solo del color.
 */
export const VERDICT_META: Record<Verdict, VerdictMeta> = {
  ALCISTA: { label: 'Alcista', Icon: RiArrowRightUpLine, text: 'text-emerald-400', bar: 'bg-emerald-500' },
  BAJISTA: { label: 'Bajista', Icon: RiArrowRightDownLine, text: 'text-rose-400', bar: 'bg-rose-500' },
  RANGO: { label: 'Rango', Icon: RiArrowLeftRightLine, text: 'text-amber-300', bar: 'bg-amber-400' },
  SIN_DATOS: { label: 'Sin datos suficientes', Icon: RiQuestionLine, text: 'text-slate-400', bar: 'bg-slate-500' },
}
