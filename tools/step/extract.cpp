#include <BRepAdaptor_Surface.hxx>
#include <BRepBndLib.hxx>
#include <BRepMesh_IncrementalMesh.hxx>
#include <BRepTools.hxx>
#include <BRep_Tool.hxx>
#include <Bnd_Box.hxx>
#include <STEPControl_Reader.hxx>
#include <StepShape_ManifoldSolidBrep.hxx>
#include <TopExp_Explorer.hxx>
#include <TopoDS.hxx>
#include <TopoDS_Face.hxx>
#include <XSControl_TransferReader.hxx>
#include <XSControl_WorkSession.hxx>
#include <cmath>
#include <fstream>
#include <nlohmann/json.hpp>
using namespace std;
using json = nlohmann::json;
double rnd(double a) { return round(a * 100000.) / 100000.; }
template <class V> json vec(const V &v) {
  return {rnd(v.X()), rnd(v.Y()), rnd(v.Z())};
}
int main(int argc, char **argv) {
  try {
    STEPControl_Reader reader;
    if (argc < 4 || reader.ReadFile(argv[1]) != IFSelect_RetDone ||
        !reader.TransferRoots())
      return 1;
    auto shape = reader.OneShape();
    auto transfer = reader.WS()->TransferReader();
    json bodies = json::array(), bores = json::array();
    Bnd_Box box;
    bool shells = !TopExp_Explorer(shape, TopAbs_SOLID).More();
    for (TopExp_Explorer it(shape, shells ? TopAbs_SHELL : TopAbs_SOLID);
         it.More(); it.Next()) {
      auto solid = it.Current();
      auto entity = Handle(StepShape_ManifoldSolidBrep)::DownCast(
          transfer->EntityFromShapeResult(solid, 1));
      string name = entity.IsNull() ? "" : entity->Name()->ToCString();
      Bnd_Box bounds;
      BRepBndLib::AddOptimal(solid, bounds, false, false);
      if (bounds.IsVoid())
        continue;
      box.Add(bounds);
      auto index = bodies.size();
      bodies.push_back({{"name", name},
                        {"min", vec(bounds.CornerMin())},
                        {"max", vec(bounds.CornerMax())}});
      map<string, json> faces;
      for (TopExp_Explorer f(solid, TopAbs_FACE); f.More(); f.Next()) {
        const auto &face = TopoDS::Face(f.Current());
        if (face.Orientation() != TopAbs_REVERSED)
          continue;
        BRepAdaptor_Surface surf(face);
        if (surf.GetType() != GeomAbs_Cylinder)
          continue;
        auto c = surf.Cylinder();
        auto axis = c.Axis().Direction();
        auto a = c.Location().Translated(gp_Vec(axis) * surf.FirstVParameter());
        auto b = c.Location().Translated(gp_Vec(axis) * surf.LastVParameter());
        if (a.Distance(b) < .1 || c.Radius() < .25)
          continue;
        json va = vec(a), vb = vec(b);
        if (vb < va)
          swap(va, vb);
        string key = json({va, vb, rnd(2 * c.Radius())}).dump();
        auto &candidate = faces[key];
        double span = surf.LastUParameter() - surf.FirstUParameter();
        if (candidate.is_null())
          candidate = {{"body", index},
                       {"a", va},
                       {"b", vb},
                       {"d", rnd(2 * c.Radius())},
                       {"sweep", rnd(span)}};
        else
          candidate["sweep"] = rnd(candidate["sweep"].get<double>() + span);
      }
      for (auto &[k, b] : faces)
        if (abs(b["sweep"].get<double>() - 2 * M_PI) < .001) {
          b.erase("sweep");
          bores.push_back(b);
        }
    }
    if (box.IsVoid())
      return 2;
    json meta = {{"shells", shells},
                 {"bodies", bodies},
                 {"bores", bores},
                 {"min", vec(box.CornerMin())},
                 {"max", vec(box.CornerMax())}};
    ofstream(argv[2]) << meta.dump(-1, ' ', false,
                                   json::error_handler_t::replace);
    BRepMesh_IncrementalMesh mesh(shape, .075, false, .32, false);
    ofstream stream(argv[3], ios::binary);
    for (TopExp_Explorer it(shape, TopAbs_FACE); it.More(); it.Next()) {
      const auto &face = TopoDS::Face(it.Current());
      TopLoc_Location loc;
      auto tri = BRep_Tool::Triangulation(face, loc);
      if (tri.IsNull())
        continue;
      const auto &tr = loc.Transformation();
      for (int i = 1; i <= tri->NbTriangles(); i++) {
        int ix[3];
        tri->Triangle(i).Get(ix[0], ix[1], ix[2]);
        if (face.Orientation() == TopAbs_REVERSED)
          swap(ix[0], ix[1]);
        for (int j : ix) {
          auto p = tri->Node(j).Transformed(tr);
          float v[] = {float(p.X()), float(p.Y()), float(p.Z())};
          stream.write((char *)v, sizeof v);
        }
      }
    }
    return stream.good() ? 0 : 3;
  } catch (Standard_Failure const &ex) {
    cerr << ex.GetMessageString() << endl;
    return 4;
  }
}
