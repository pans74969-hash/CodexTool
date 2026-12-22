interface CommandBuilder<T> {
    addCmd(cmd: string, handler: (data: T) => T | Promise<T>, desc: string): void;
}
/** Local registrations; querying and execution happen only on incoming RPC calls. */
declare class Commands {
    private categories;
    register(category: string, register: (builder: CommandBuilder<any>) => void): void;
    registerRaw(category: string, register: (builder: CommandBuilder<string>) => void): void;
    unregister(category: string): void;
    list(): {
        commands: {
            cmd: string;
            desc: string;
        }[];
    };
    execute(cmd: string, data: string): Promise<{
        data: string;
    }>;
}

interface SpectorSource {
    onCapture: {
        add(listener: (capture: unknown) => void): number;
        remove(id: number): void;
    };
    captureNextFrame(context: WebGLRenderingContext | WebGL2RenderingContext, quickCapture?: boolean, fullCapture?: boolean): void;
    stopCapture(): unknown;
}
declare class SpectorFrames {
    private source?;
    private capturing;
    install(spector: SpectorSource, context: WebGLRenderingContext | WebGL2RenderingContext): void;
    capture(fullCapture: boolean, onCapture: () => void): Promise<{
        bytes: Uint8Array;
        capturedAtMs: number;
    }>;
}

interface GameDebug {
    markInteractive(): void;
    installSpector: SpectorFrames["install"];
    listCommands(): ReturnType<Commands["list"]>;
    executeCommand(cmd: string, data?: object): Promise<unknown>;
    captureStates(names?: string[]): {
        name: string;
        data?: object;
        error?: string;
    }[];
    registerCommands(category: string, register: (builder: CommandBuilder<any>) => void): void;
    registerCommandsRaw(category: string, register: (builder: CommandBuilder<string>) => void): void;
    unregisterCommands(category: string): void;
    registerStatesCapture(name: string, capture: () => object): void;
    unregisterStatesCapture(name: string): void;
    /** Marks the one performance diagnosis interval independently of business stages/tasks. */
    diagnosis: {
        begin(): void;
        end(): void;
    };
    task: {
        begin(name: string, data?: Record<string, unknown>): void;
        end(name: string): void;
    };
    counter(name: string, value: number): void;
    stage(name: string, data?: Record<string, unknown>): void;
    event(name: string, data?: Record<string, unknown>): void;
}
declare global {
    var GD_DEBUG: GameDebug;
}

export type { CommandBuilder, GameDebug };
