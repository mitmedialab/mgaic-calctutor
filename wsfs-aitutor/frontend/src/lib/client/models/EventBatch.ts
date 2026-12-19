/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { BoardEvent } from './BoardEvent';
export type EventBatch = {
    /**
     * The recording tab's id.
     */
    client: string;
    /**
     * The tab's clock as it sent the batch (`Date.now()`), ms.
     */
    sent: number;
    events: Array<BoardEvent>;
};

