/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * One thing that happened on a board, as the recording tab saw it.
 */
export type BoardEvent = {
    /**
     * Its place in the tab's recording.
     */
    seq: number;
    /**
     * The tab's clock when it happened (`Date.now()`), ms.
     */
    't': number;
    /**
     * `performance.now()` when it happened, ms.
     */
    mono: number;
    /**
     * The board's path in the workspace.
     */
    path: string;
    kind: 'create' | 'update' | 'delete' | 'points' | 'pointer';
    by?: 'person' | 'tutor';
    /**
     * The tldraw record it is about.
     */
    id?: (string | null);
    data?: Record<string, any>;
};

