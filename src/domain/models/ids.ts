// Ids marcados (branded). Todos son UUID v7 generados en el cliente; el brand solo
// existe en tiempo de compilación y evita pasar un WorkoutId donde iba un ExerciseId.

export type GroupId = string & { readonly __brand: 'GroupId' };
export type ExerciseId = string & { readonly __brand: 'ExerciseId' };
export type RoutineId = string & { readonly __brand: 'RoutineId' };
export type RoutineExerciseId = string & { readonly __brand: 'RoutineExerciseId' };
export type RoutineSetId = string & { readonly __brand: 'RoutineSetId' };
export type WorkoutId = string & { readonly __brand: 'WorkoutId' };
export type WorkoutExerciseId = string & { readonly __brand: 'WorkoutExerciseId' };
export type SetId = string & { readonly __brand: 'SetId' };
export type BodyWeightId = string & { readonly __brand: 'BodyWeightId' };
