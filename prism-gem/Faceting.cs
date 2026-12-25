using V=System.Numerics.Vector3;
using Q=System.Numerics.Quaternion;
using static System.MathF;

partial class Prism {
    readonly V offset;
    static float Grain(V q){
        float veins=q.Y*16-q.X*8+q.Z*5+Sin(q.X*8+q.Z*3);
        return .16f*Sin(veins)+.19f*Sin(veins*2.4f+q.Z*9)+.25f*Sin(q.Z*9+2*Sin(q.X*4)+q.Y*4)
             +.084f*Sin(veins*6+q.X*38)+.22f*Sin(173*q.X+127*q.Z)*Cos(258*q.Y);
    }
    // Keep the finished cut in local space so every successive half-space
    // has the very same normal and offset used in the rotating final jewel.
    static Face[] Finished(){
        var gem=new Prism(0);
        return gem.faces.Select(f=>new Face(V.Transform(f.N,Q.Conjugate(gem.rot)),f.H)).ToArray();
    }
    static readonly Face[] complete=Finished();
    static readonly int[] cuts={0,57,21,55,19};
    static IEnumerable<Face> Rough(){
        var rng=new Random(1357);
        for(int i=0;i<28;i++){
            float y=2f*(i+.5f)/28-1,angle=2.39996f*i+.64f,r=Sqrt(1-y*y);
            V n=new V(r*Sin(angle),y,r*Cos(angle));
            float h=1.027f+.117f*rng.NextSingle()+.074f*n.X-.13f*Max(0,y);
            // Leave clearance around the entire brilliant, down to its tip.
            h=Max(h,Max(r*1.012f+.05f*Abs(y),-1.08f*y)+.015f);
            yield return new Face(n,h,true);
        }
    }
    static float Lerp(float a,float b,float u)=>a+(b-a)*u;
    static float Ease(float v){v=Clamp(v);return v*v*(3-2*v);}
    static readonly Face[] rough=Rough().ToArray();
    Prism(IEnumerable<Face> local,Q pose,V position,float zoom,float lift,float seconds){
        rot=pose;offset=position;scale=zoom;center=lift;t=seconds;
        faces=local.Select(f=>{
            V n=V.Transform(f.N,rot);
            return new Face(n,f.H+V.Dot(n,position),f.Raw);
        }).ToArray();
    }
    static Q Pose(float pitch,float yaw,float roll)=>
        Q.CreateFromYawPitchRoll(0,pitch,roll)*Q.CreateFromYawPitchRoll(yaw,0,0);

    static void SaveCut(int i,int[] px,string layer=""){
        byte[] buf=new byte[px.Length*4];
        Buffer.BlockCopy(px,0,buf,0,buf.Length);
        File.WriteAllBytes($"work/cut/{i}{layer}.raw",buf);
    }
    static void GenerateCuts(){
        Directory.CreateDirectory("work/cut");
        const int duration=28;
        const int spin=56;
        float[] yaw={.33f,.1f,.39f,-.36f,.39f,-.35f};
        float[] pitches={.18f,.42f,-.14f,-.19f,.28f,.32f};
        float[] rolls={-.078f,.028f,-.12f,.098f,.12f,-.115f};
        float[] height={-.021f,.149f,.157f,.16f,.17f,.17f};
        float[] scale={.80f,.82f,.826f,.835f,.85f,.86f};
        Q Rest(int i)=>Pose(pitches[i],yaw[i],rolls[i]);
        var lines=new float[5][];
        for(int i=0;i<cuts.Length;i++){
            Face f=complete[cuts[i]];
            // Align the saw plane to the optical centre for an edge-on cut.
            Q edge=i==0?Pose(Asin(.119f*f.H),.21f,.04f):
                Pose(0,-Sign(f.N.X)*Asin(.119f*f.H/Abs(f.N.X)),.012f*Sign(f.N.X));
            var n=V.Transform(f.N,edge);
            lines[i]=new[]{n.X,-n.Y,f.H*Radius*scale[i]-n.Y*height[i]*Radius*scale[i]};
        }
        File.WriteAllText("work/cut/lines.json",System.Text.Json.JsonSerializer.Serialize(lines));
        SaveCut(0,new Prism(rough,Rest(0),V.Zero,scale[0],height[0],0).Render());
        Parallel.For(0,5*duration,idx=>{
            int pass=idx/duration,frame=idx%duration;
            Face f=complete[cuts[pass]];
            Q edge=pass==0?Pose(Asin(.119f*f.H),.21f,.04f):
                Pose(0,-Sign(f.N.X)*Asin(.119f*f.H/Abs(f.N.X)),.012f*Sign(f.N.X));
            var part=rough.Concat(cuts.Take(pass).Select(j=>complete[j])).ToArray();
            float progress=Ease((frame-12)/15f);
            Q pose=frame<6?Q.Slerp(Rest(pass),edge,Ease(frame/6f)):Q.Slerp(edge,Rest(pass+1),progress);
            if(frame==6)SaveCut(idx+1,new Prism(part,edge,V.Zero,scale[pass],height[pass],pass*.62f+.12f).Render(),"a");
            float zoom=Lerp(scale[pass],scale[pass+1],progress),lift=Lerp(height[pass],height[pass+1],progress);
            float angle=(pass+frame/27f)*.62f;
            var body=frame<6?part:part.Append(f);
            SaveCut(idx+1,new Prism(body,pose,V.Zero,zoom,lift,angle).Render());
            if(frame>=6&&frame<=24){
                float a=Max(0,frame-12);
                var n=V.Transform(f.N,edge);
                V pivot=n*f.H;
                Q tumble=Q.CreateFromYawPitchRoll(.098f*a,.055f*a,Sign(n.X)*.087f*a);
                V shift=pivot-V.Transform(pivot,tumble)+n*(.12f*a+.007f*a*a)
                    +new V((pass==0?-.048f:.015f*Sign(n.X))*a,-.0048f*a*a,0);
                Face stop=new(-f.N,-f.H);
                var chip=new Prism(part.Append(stop),tumble*edge,shift,scale[pass],height[pass],angle);
                SaveCut(idx+1,chip.Render(),"b");
            }
        });
        // Rotate through the remaining sets of pavilion and crown facets.
        Parallel.For(0,spin,i=>{
            float u=Ease(i/(spin-1f)),end=Ease((i-39)/16f);
            float a=Lerp(yaw[5],.19f+Tau+PI*.25f,u);
            Q pose=Pose(Lerp(.32f-.48f*Sin(PI*u),.248f+.136f*Cos(-.36f),end),a,
                Lerp(-.115f*Cos(Tau*u),-.149f*Cos(.5f),end));
            var active=cuts.ToList();
            for(int m=0;m<8;m++){
                int sector=(8-m)%8;
                if(i>=3+4*m)active.Add(3+9*sector);
                if(i>=5+4*m)active.Add(1+9*sector);
                if(i>=7+4*m)active.AddRange(Enumerable.Range(1+9*sector,9));
            }
            var local=active.Distinct().Select(j=>complete[j]);
            if(i<36)local=rough.Concat(local);
            var obj=new Prism(local,pose,V.Zero,Lerp(scale[5],1,u),
              Lerp(height[5],.204f+.038f*Sin(.35f),u),Lerp(3.1f,Tau,u));
            SaveCut(141+i,obj.Render());
        });
    }
}
